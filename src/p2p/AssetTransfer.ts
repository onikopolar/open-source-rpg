// src/p2p/AssetTransfer.ts
// Transferência de assets via WebRTC DataChannel com chunking.
//
// Protocolo (mensagens no DataChannel):
//   JSON:   { type: "asset:start", assetId, fileName, mimeType, totalChunks, ... }
//   BINARY: [4 bytes chunkIndex BigEndian][...chunk data...]
//   JSON:   { type: "asset:ack", assetId, chunkIndex }
//   JSON:   { type: "asset:complete", assetId }
//
// Chunking é necessário porque DataChannel tem limite ~16KB
// por mensagem em muitos browsers.

import type {
  AssetMetadata,
  ProgressCallback,
  AssetReceivedCallback,
} from './types';
import { TransferState } from './types';
import { p2pLog } from './logger';

const CHUNK_SIZE = 16 * 1024; // 16KB
const INDEX_SIZE = 4;         // chunkIndex uint32 BE
const ID_LEN_SIZE = 2;        // comprimento do assetId uint16 BE
const MIN_HEADER_SIZE = INDEX_SIZE + ID_LEN_SIZE;

interface ReceiveState {
  assetId: string;
  peerId: string;
  chunks: (ArrayBuffer | null)[];
  totalChunks: number;
  receivedChunks: number;
  metadata: AssetMetadata;
  /** Callback para enviar ACKs de volta pelo DataChannel */
  sendAck: (msg: string) => void;
}

interface SendState {
  assetId: string;
  peerId: string;
  chunks: ArrayBuffer[];
  totalChunks: number;
  channel: RTCDataChannel;
  metadata: AssetMetadata;
  ackedChunks: Set<number>;
}

export class AssetTransfer {
  private receiveStates = new Map<string, ReceiveState>();
  private sendStates = new Map<string, SendState>();
  private onProgress: ProgressCallback | null = null;
  private onAssetReceived: AssetReceivedCallback | null = null;

  setOnProgress(cb: ProgressCallback): void { this.onProgress = cb; }
  setOnAssetReceived(cb: AssetReceivedCallback): void { this.onAssetReceived = cb; }

  /**
   * Cancela e libera todos os transfers associados a um peer.
   * Chamado quando a conexão com esse peer cai (erro de DataChannel,
   * ICE failed, peer saiu da sala). Sem isso, os buffers de chunks
   * ficam presos para sempre porque o `AssetTransfer` não tem outra
   * via de saber que o peer sumiu.
   */
  cancelPeer(peerId: string): void {
    for (const [id, s] of this.receiveStates) {
      if (s.peerId === peerId) this.receiveStates.delete(id);
    }
    for (const [id, s] of this.sendStates) {
      if (s.peerId === peerId) this.sendStates.delete(id);
    }
  }

  /**
   * Cancela e libera todos os transfers em andamento. Chamado no
   * teardown do hook (cleanup do useEffect, reconnect de socket).
   */
  cancelAll(): void {
    this.receiveStates.clear();
    this.sendStates.clear();
  }

  // ─── Envio ─────────────────────────────────────────────

  async sendAsset(
    peerId: string,
    channel: RTCDataChannel,
    assetId: string,
    blob: Blob,
    metadata: AssetMetadata,
  ): Promise<void> {
    if (channel.readyState !== 'open') {
      throw new Error(`DataChannel not open for ${assetId}: ${channel.readyState}`);
    }

    const buffer = await blob.arrayBuffer();
    const totalChunks = Math.ceil(buffer.byteLength / CHUNK_SIZE);
    const chunks: ArrayBuffer[] = [];
    for (let i = 0; i < totalChunks; i++) {
      const s = i * CHUNK_SIZE;
      chunks.push(buffer.slice(s, Math.min(s + CHUNK_SIZE, buffer.byteLength)));
    }

    const state: SendState = {
      assetId, peerId, chunks, totalChunks, channel, metadata,
      ackedChunks: new Set(),
    };
    this.sendStates.set(assetId, state);

    // ASSET_START (JSON)
    p2pLog.info('XFER', `Iniciando ${assetId} (${(buffer.byteLength / 1024).toFixed(1)}KB, ${totalChunks} chunks)`);
    channel.send(JSON.stringify({
      type: 'asset:start',
      assetId,
      fileName: metadata.fileName,
      mimeType: metadata.mimeType,
      totalChunks,
      totalBytes: buffer.byteLength,
      chunkSize: CHUNK_SIZE,
      category: metadata.category,
    }));

    // 0 bytes: sem chunks, envia COMPLETE imediatamente
    if (totalChunks === 0) {
      p2pLog.info('XFER', `${assetId}: 0 bytes → COMPLETE imediato`);
      channel.send(JSON.stringify({ type: 'asset:complete', assetId }));
      this.sendStates.delete(assetId);
      return;
    }

    // Rajada inicial de chunks
    this.sendChunkBurst(state, 5);
  }

  // ─── Recebimento ───────────────────────────────────────

  handleMessage(peerId: string, event: MessageEvent, sendAck: (msg: string) => void): void {
    if (typeof event.data === 'string') {
      try {
        const msg = JSON.parse(event.data);
        switch (msg.type) {
          case 'asset:start':
            this.onAssetStart(peerId, msg, sendAck);
            break;
          case 'asset:ack':
            this.onAssetAck(msg);
            break;
          case 'asset:complete':
            this.onAssetComplete(msg);
            break;
        }
      } catch { /* invalid JSON, ignore */ }
    } else if (event.data instanceof ArrayBuffer) {
      this.onBinaryChunk(peerId, event.data);
    } else if (event.data instanceof Blob) {
      const r = new FileReader();
      r.onload = () => {
        if (r.result instanceof ArrayBuffer) this.onBinaryChunk(peerId, r.result);
      };
      r.readAsArrayBuffer(event.data);
    }
  }

  // ─── Handlers ──────────────────────────────────────────

  private onAssetStart(
    peerId: string,
    msg: { assetId: string; fileName: string; mimeType: string;
           totalChunks: number; totalBytes: number; category: string },
    sendAck: (msg: string) => void,
  ): void {
    // Reenvio com mesmo assetId: descarta o state antigo antes de
    // sobrescrever. Evita perder os chunks já recebidos quando o
    // remetente reenvia o ASSET_START (glare/reconexão).
    if (this.receiveStates.has(msg.assetId)) {
      this.receiveStates.delete(msg.assetId);
    }

    this.receiveStates.set(msg.assetId, {
      assetId: msg.assetId,
      peerId,
      chunks: new Array(msg.totalChunks).fill(null),
      totalChunks: msg.totalChunks,
      receivedChunks: 0,
      metadata: {
        assetId: msg.assetId,
        fileName: msg.fileName,
        mimeType: msg.mimeType,
        totalBytes: msg.totalBytes,
        category: (msg.category as AssetMetadata['category']) || 'generic',
      },
      sendAck,
    });

    this.onProgress?.({
      assetId: msg.assetId,
      state: TransferState.TRANSFERRING,
      bytesReceived: 0,
      totalBytes: msg.totalBytes,
      percentage: 0,
      peerId,
    });
  }

  private onBinaryChunk(peerId: string, buffer: ArrayBuffer): void {
    if (buffer.byteLength < MIN_HEADER_SIZE) return;

    const view = new DataView(buffer, 0, MIN_HEADER_SIZE);
    const chunkIndex = view.getUint32(0, false);
    const idLen = view.getUint16(INDEX_SIZE, false);
    const dataOffset = MIN_HEADER_SIZE + idLen;
    if (buffer.byteLength < dataOffset) return; // header truncado

    const assetId = new TextDecoder().decode(
      new Uint8Array(buffer, MIN_HEADER_SIZE, idLen)
    );

    const state = this.receiveStates.get(assetId);
    if (!state) return; // transfer cancelado ou não iniciado
    if (chunkIndex >= state.totalChunks) return;
    if (state.chunks[chunkIndex]) return; // duplicado

    state.chunks[chunkIndex] = buffer.slice(dataOffset);
    state.receivedChunks++;

    state.sendAck(JSON.stringify({ type: 'asset:ack', assetId, chunkIndex }));

    const pct = Math.round((state.receivedChunks / state.totalChunks) * 100);
    this.onProgress?.({
      assetId, state: TransferState.TRANSFERRING,
      bytesReceived: state.receivedChunks * CHUNK_SIZE,
      totalBytes: state.metadata.totalBytes,
      percentage: Math.min(pct, 100),
      peerId,
    });
  }

  private onAssetAck(msg: { assetId: string; chunkIndex: number }): void {
    const state = this.sendStates.get(msg.assetId);
    if (!state) return;

    state.ackedChunks.add(msg.chunkIndex);

    if (state.ackedChunks.size >= state.totalChunks) {
      p2pLog.info('XFER', `${msg.assetId}: transferência concluída (${state.totalChunks} chunks)`);
      state.channel.send(JSON.stringify({ type: 'asset:complete', assetId: msg.assetId }));
      const { metadata } = state;
      this.sendStates.delete(msg.assetId);
      this.onProgress?.({
        assetId: msg.assetId, state: TransferState.COMPLETE,
        bytesReceived: metadata.totalBytes,
        totalBytes: metadata.totalBytes,
        percentage: 100, peerId: '',
      });
    } else {
      this.sendChunkBurst(state, 3);
    }
  }

  private onAssetComplete(msg: { assetId: string }): void {
    const state = this.receiveStates.get(msg.assetId);
    if (!state) return;

    const missing = state.chunks.findIndex(c => c === null);
    if (missing !== -1) {
      // Sem o delete, o state (com todos os chunks recebidos) ficava
      // no Map para sempre. Um transfer incompleto virava vazamento
      // de memória permanente. Cancela e libera.
      console.error(`[AssetTransfer] Missing chunk ${missing} for ${msg.assetId} — descartando`);
      this.receiveStates.delete(msg.assetId);
      return;
    }

    const total = state.chunks.reduce((s, c) => s + (c?.byteLength ?? 0), 0);
    const merged = new Uint8Array(total);
    let off = 0;
    for (const c of state.chunks) {
      if (c) { merged.set(new Uint8Array(c), off); off += c.byteLength; }
    }

    const blob = new Blob([merged], { type: state.metadata.mimeType });
    this.receiveStates.delete(msg.assetId);
    this.onAssetReceived?.(msg.assetId, blob, state.metadata);
  }

  // ─── Chunk sending ─────────────────────────────────────

  private sendChunkBurst(state: SendState, count: number): void {
    let sent = 0;
    for (let i = 0; i < state.totalChunks && sent < count; i++) {
      if (!state.ackedChunks.has(i)) {
        this.sendChunk(state, i);
        sent++;
      }
    }
  }

  private sendChunk(state: SendState, idx: number): void {
    const data = state.chunks[idx];
    const idBytes = new TextEncoder().encode(state.assetId);
    const packet = new ArrayBuffer(MIN_HEADER_SIZE + idBytes.byteLength + data.byteLength);
    const view = new DataView(packet);
    view.setUint32(0, idx, false);
    view.setUint16(INDEX_SIZE, idBytes.byteLength, false);
    new Uint8Array(packet, MIN_HEADER_SIZE, idBytes.byteLength).set(idBytes);
    new Uint8Array(packet, MIN_HEADER_SIZE + idBytes.byteLength).set(new Uint8Array(data));
    try { state.channel.send(packet); } catch (e) {
      console.error(`[AssetTransfer] Chunk ${idx}/${state.totalChunks} failed:`, e);
    }
  }
}