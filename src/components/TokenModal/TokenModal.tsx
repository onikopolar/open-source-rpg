import React, { useState, useEffect, useRef, useCallback } from "react";
import TokenDesign from "./TokenDesign";
import DragDropSystem from "../../utils/DragDropSystem";

export type TokenTemplate = {
  id: string;
  tokenId: string;
  nome: string | null;
  imageUrl: string | null;
  larguraOriginal: number;
  alturaOriginal: number;
  mimeType: string | null;
  folderId: string | null;
  createdAt: string;
};

export type TokenFolder = {
  id: string;
  nome: string;
  parentId: string | null;
  createdAt: string;
  updatedAt: string;
};

export type TokenClipboard = { id: string; nome: string | null } | null;

interface TokenModalProps {
  open?: boolean;
  onClose?: () => void;
}

export default function TokenModal({ open = false, onClose }: TokenModalProps) {
  // === Estado (fonte única de verdade) ===
  const [tokens, setTokens] = useState<TokenTemplate[]>([]);
  const [folders, setFolders] = useState<TokenFolder[]>([]);
  const [pastaAtualId, setPastaAtualId] = useState<string | null>(null);
  const [historicoPastas, setHistoricoPastas] = useState<string[]>([]);
  const [tokenClipboard, setTokenClipboard] = useState<TokenClipboard>(null);

  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const [openState, setOpenState] = useState(open);
  useEffect(() => { setOpenState(open); }, [open]);

  const modalRef = useRef<HTMLDivElement | null>(null);
  const pastaModalRef = useRef<HTMLDivElement | null>(null);

  const pastaAtual = pastaAtualId
    ? folders.find((f) => f.id === pastaAtualId) ?? null
    : null;

  // === Carregamento ===
  const carregar = useCallback(async () => {
    setLoading(true);
    setErro(null);
    try {
      const [rTokens, rFolders] = await Promise.all([
        fetch("/api/Tabletop/tokens"),
        fetch("/api/Tabletop/folders"),
      ]);
      if (!rTokens.ok || !rFolders.ok) throw new Error("Falha ao carregar biblioteca");
      const tokensData: any[] = await rTokens.json();
      const foldersData: any[] = await rFolders.json();
      setTokens(
        tokensData.map((t) => ({
          id: t.id,
          tokenId: t.tokenId,
          nome: t.nome,
          imageUrl: t.imageUrl,
          larguraOriginal: t.larguraOriginal,
          alturaOriginal: t.alturaOriginal,
          mimeType: t.mimeType,
          folderId: t.folderId ?? null,
          createdAt: t.createdAt,
        }))
      );
      setFolders(
        foldersData.map((f) => ({
          id: f.id,
          nome: f.nome,
          parentId: f.parentId ?? null,
          createdAt: f.createdAt,
          updatedAt: f.updatedAt,
        }))
      );
    } catch (e: any) {
      setErro(e.message || "Erro ao carregar biblioteca");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (openState) carregar();
  }, [openState, carregar]);

  useEffect(() => {
    if (!openState) {
      setPastaAtualId(null);
      setHistoricoPastas([]);
      setTokenClipboard(null);
    }
  }, [openState]);

  const fechar = () => {
    setOpenState(false);
    onClose?.();
  };

  // === Navegação ===
  const abrirPasta = (id: string) => {
    if (pastaAtualId) setHistoricoPastas((prev) => [...prev, pastaAtualId]);
    setPastaAtualId(id);
  };

  const voltarPasta = () => {
    if (historicoPastas.length === 0) {
      setPastaAtualId(null);
      return;
    }
    const anterior = historicoPastas[historicoPastas.length - 1];
    setHistoricoPastas((prev) => prev.slice(0, -1));
    setPastaAtualId(anterior);
  };

  // Evento externo "abrirPasta" (mantido para não quebrar quem dispara)
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      const id =
        typeof detail?.pasta === "object"
          ? detail.pasta?.id
          : detail?.pastaId ?? detail?.pasta;
      if (typeof id === "string") setPastaAtualId(id);
      setOpenState(true);
    };
    window.addEventListener("abrirPasta", handler);
    return () => window.removeEventListener("abrirPasta", handler);
  }, []);

  // === Tokens ===
  const renomearToken = async (id: string, nome: string) => {
    const res = await fetch(`/api/Tabletop/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nome }),
    });
    if (!res.ok) {
      setErro("Erro ao renomear token");
      return;
    }
    setTokens((prev) => prev.map((t) => (t.id === id ? { ...t, nome } : t)));
  };

  const excluirToken = async (id: string) => {
    const res = await fetch(`/api/Tabletop/${id}`, { method: "DELETE" });
    if (!res.ok) {
      setErro("Erro ao excluir token");
      return;
    }
    setTokens((prev) => prev.filter((t) => t.id !== id));
  };

  const moverToken = async (id: string, folderId: string | null) => {
    const res = await fetch(`/api/Tabletop/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ folderId }),
    });
    if (!res.ok) {
      setErro("Erro ao mover token");
      return;
    }
    setTokens((prev) =>
      prev.map((t) => (t.id === id ? { ...t, folderId } : t))
    );
  };

  const copiarToken = (id: string) => {
    const t = tokens.find((x) => x.id === id);
    if (t) setTokenClipboard({ id: t.id, nome: t.nome });
  };

  const colarToken = async (folderId: string | null) => {
    if (!tokenClipboard) return;
    await moverToken(tokenClipboard.id, folderId);
    setTokenClipboard(null);
  };

  // === Pastas ===
  const criarPasta = async (nome: string, parentId: string | null): Promise<string | null> => {
    const res = await fetch("/api/Tabletop/folders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nome, parentId }),
    });
    if (!res.ok) {
      setErro("Erro ao criar pasta");
      return null;
    }
    const f = await res.json();
    setFolders((prev) => [
      ...prev,
      { id: f.id, nome: f.nome, parentId: f.parentId ?? null, createdAt: f.createdAt, updatedAt: f.updatedAt },
    ]);
    return f.id;
  };

  const renomearPasta = async (id: string, nome: string) => {
    const res = await fetch(`/api/Tabletop/folders/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nome }),
    });
    if (!res.ok) {
      setErro("Erro ao renomear pasta");
      return;
    }
    setFolders((prev) =>
      prev.map((f) => (f.id === id ? { ...f, nome } : f))
    );
  };

  const excluirPasta = async (id: string) => {
    const res = await fetch(`/api/Tabletop/folders/${id}`, { method: "DELETE" });
    if (!res.ok) {
      setErro("Erro ao excluir pasta");
      return;
    }
    const { reparentedTo } = await res.json();
    const novoPai: string | null = reparentedTo ?? null;
    setFolders((prev) =>
      prev
        .filter((f) => f.id !== id)
        .map((f) => (f.parentId === id ? { ...f, parentId: novoPai } : f))
    );
    setTokens((prev) =>
      prev.map((t) => (t.folderId === id ? { ...t, folderId: novoPai } : t))
    );
    if (pastaAtualId === id) voltarPasta();
  };

  const moverPasta = async (id: string, parentId: string | null) => {
    const res = await fetch(`/api/Tabletop/folders/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ parentId }),
    });
    if (!res.ok) {
      setErro("Erro ao mover pasta");
      return;
    }
    setFolders((prev) =>
      prev.map((f) => (f.id === id ? { ...f, parentId } : f))
    );
  };

  // === Upload (a imagem já vem pronta do TokenDesign) ===
  const uploadToken = async ({
    nome,
    imageUrl,
    folderId,
  }: {
    nome: string;
    imageUrl: string | null;
    folderId: string | null;
  }) => {
    if (!imageUrl || !nome.trim()) return;
    const res = await fetch("/api/Tabletop/tokens", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tokenId: `token-${Date.now()}`,
        nome: nome.trim(),
        x: 0,
        y: 0,
        escala: 1,
        larguraOriginal: 50,
        alturaOriginal: 50,
        imageUrl,
        folderId: folderId ?? undefined,
      }),
    });
    if (!res.ok) {
      setErro("Erro ao salvar token");
      return;
    }
    const saved = await res.json();
    setTokens((prev) => [
      ...prev,
      {
        id: saved.id,
        tokenId: saved.tokenId,
        nome: saved.nome,
        imageUrl: saved.imageUrl,
        larguraOriginal: saved.larguraOriginal,
        alturaOriginal: saved.alturaOriginal,
        mimeType: saved.mimeType,
        folderId: saved.folderId ?? null,
        createdAt: saved.createdAt,
      },
    ]);
  };

  // === Zona de drop do painel de pasta ===
  useEffect(() => {
    if (!openState || !pastaAtualId || !pastaModalRef.current) return;
    const zoneId = `Pasta-${pastaAtualId}`;
    DragDropSystem.registerZone(zoneId, pastaModalRef.current, {
      onJsonDrop: async (dados: any) => {
        if (!dados?.id) return;
        if (dados.tipo === "token") await moverToken(dados.id, pastaAtualId);
        else if (dados.tipo === "pasta" && dados.id !== pastaAtualId)
          await moverPasta(dados.id, pastaAtualId);
      },
    });
    return () => {
      DragDropSystem.unregisterZone(zoneId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openState, pastaAtualId]);

  return (
    <TokenDesign
      isOpen={openState}
      onClose={fechar}
      tokens={tokens}
      folders={folders}
      pastaAtual={pastaAtual}
      pastaAtualId={pastaAtualId}
      podeVoltar={pastaAtualId !== null}
      loading={loading}
      erro={erro}
      abrirPasta={abrirPasta}
      voltarPasta={voltarPasta}
      renomearToken={renomearToken}
      excluirToken={excluirToken}
      moverToken={moverToken}
      copiarToken={copiarToken}
      colarToken={colarToken}
      tokenClipboard={tokenClipboard}
      criarPasta={criarPasta}
      renomearPasta={renomearPasta}
      excluirPasta={excluirPasta}
      moverPasta={moverPasta}
      uploadToken={uploadToken}
      modalRef={modalRef}
      pastaModalRef={pastaModalRef}
    />
  );
}