import React from "react";
import { excluirTokensEmLote } from './UtilitariosToken';
import VisibilityIcon from '@mui/icons-material/Visibility';
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff';
import LockIcon from '@mui/icons-material/Lock';
import LockOpenIcon from '@mui/icons-material/LockOpen';
import DeleteIcon from '@mui/icons-material/Delete';
import FlipIcon from '@mui/icons-material/Flip';

type Token = any; // substituir pelo tipo real depois

type FeedbackType = 'success' | 'error' | 'warning' | 'info';

interface MenuContextoTokenProps {
  x: number;
  y: number;
  aberto: boolean;
  onFechar: () => void;
  tokenId?: string | null;
  camadaId?: string | null;
  tipo?: string;
  tokenNome?: string;
  estaOculto?: boolean;
  estaBloqueado?: boolean;
  isMaster?: boolean;
  grupoSelecionado?: number[];
  deletarToken: (id: string) => Promise<any>;
  atualizarToken: (id: string, dados: any) => Promise<any>;
  socket?: any;
  tabletopId?: string;
  nevoa?: any;
  despacharUI: (action: any) => void;
  emitirTokenDeleted?: (id: string) => void;
  emitirTokenVisibilityChanged?: (id: string, oculto: boolean) => void;
  emitirTokenLockChanged?: (id: string, bloqueado: boolean) => void;
  emitirTokenInverted?: (id: string, invertido: boolean) => void;
  tokensLocal: Token[];
  setTokensLocal: React.Dispatch<React.SetStateAction<Token[]>>;
}

export const MenuContextoToken = React.forwardRef<HTMLDivElement, MenuContextoTokenProps>(({
  x,
  y,
  aberto,
  onFechar,
  tokenId,
  camadaId,
  tipo = 'token',
  tokenNome,
  estaOculto = false,
  estaBloqueado = false,
  isMaster = false,
  grupoSelecionado = [],
  deletarToken,
  atualizarToken,
  socket,
  tabletopId,
  nevoa,
  despacharUI,
  emitirTokenDeleted,
  emitirTokenVisibilityChanged,
  emitirTokenLockChanged,
  emitirTokenInverted,
  tokensLocal,
  setTokensLocal,
}, ref) => {
  if (!aberto) return null;

  const isNevoa = tipo === 'nevoa';
  const isGrupo = grupoSelecionado.length > 1;
  const idsDoGrupo = isGrupo
    ? grupoSelecionado.map(i => tokensLocal[i]?.id).filter(Boolean)
    : [];
  const textoOcultar = estaOculto ? "Mostrar (todos veem)" : "Ocultar (só eu vejo)";
  const textoBloquear = estaBloqueado ? "Desbloquear token" : "Bloquear token";

  const feedback = (message: string, type: FeedbackType = 'success') =>
    despacharUI({ type: 'SET_FEEDBACK', payload: { message, type } });

  const emitirSeConectado = (fn: ((...args: any[]) => void) | undefined, ...args: any[]) => {
    if (socket?.connected && fn) fn(...args);
  };

  const patchTokenLocal = (id: string, patch: Partial<Token>) =>
    setTokensLocal(prev => prev.map(t => (t.id === id ? { ...t, ...patch } : t)));

  const patchGrupoLocal = (ids: string[], patch: Partial<Token>) =>
    setTokensLocal(prev => prev.map(t => (ids.includes(t.id) ? { ...t, ...patch } : t)));

  const btnStyle: React.CSSProperties = {
    width: '100%', padding: '10px 12px', backgroundColor: 'transparent',
    border: 'none', borderBottom: '1px solid #333', color: '#fff',
    textAlign: 'left', cursor: 'pointer', fontSize: '14px',
    display: 'flex', alignItems: 'center', gap: '12px'
  };
  const hoverOn = (e: React.MouseEvent<HTMLButtonElement>) => e.currentTarget.style.backgroundColor = '#3a3a3a';
  const hoverOff = (e: React.MouseEvent<HTMLButtonElement>) => e.currentTarget.style.backgroundColor = 'transparent';

  const handleDeletarGrupo = () => {
    excluirTokensEmLote(
      idsDoGrupo,
      isMaster,
      deletarToken,
      setTokensLocal,
      socket,
      emitirTokenDeleted,
      despacharUI,
      onFechar
    );
  };

  const handleOcultarGrupo = (ocultar: boolean) => {
    if (!isMaster || idsDoGrupo.length === 0) { onFechar(); return; }
    idsDoGrupo.forEach(id => {
      atualizarToken(id, { oculto: ocultar }).then(() => {
        despacharUI({ type: 'SET_TOKEN_VISIBILITY', payload: { tokenId: id, oculto: ocultar } });
        emitirSeConectado(emitirTokenVisibilityChanged, id, ocultar);
      }).catch(() => { });
    });
    patchGrupoLocal(idsDoGrupo, { oculto: ocultar });
    feedback(ocultar ? 'Tokens ocultados' : 'Tokens visíveis');
    onFechar();
  };

  const handleBloquearGrupo = (bloquear: boolean) => {
    if (!isMaster || idsDoGrupo.length === 0) { onFechar(); return; }
    idsDoGrupo.forEach(id => {
      atualizarToken(id, { bloqueado: bloquear }).then(() => {
        despacharUI({ type: 'SET_TOKEN_BLOCK', payload: { tokenId: id, bloqueado: bloquear } });
        emitirSeConectado(emitirTokenLockChanged, id, bloquear);
      }).catch(() => { });
    });
    patchGrupoLocal(idsDoGrupo, { bloqueado: bloquear });
    feedback(bloquear ? 'Tokens bloqueados' : 'Tokens desbloqueados');
    onFechar();
  };

  const handleOcultar = () => {
    if (!isMaster || isNevoa) {
      onFechar();
      return;
    }

    const novoEstado = !estaOculto;

    patchTokenLocal(tokenId!, { oculto: novoEstado });

    atualizarToken(tokenId!, { oculto: novoEstado })
      .then(() => {
        despacharUI({
          type: 'SET_TOKEN_VISIBILITY',
          payload: { tokenId, oculto: novoEstado },
        });
        emitirSeConectado(emitirTokenVisibilityChanged, tokenId!, novoEstado);
        feedback(novoEstado ? 'Token ocultado' : 'Token visível');
      })
      .catch((err) => {
        console.error('[MenuContextoToken] Erro ao alterar visibilidade:', err);
        patchTokenLocal(tokenId!, { oculto: !novoEstado });
        feedback('Erro ao alterar visibilidade', 'error');
      });

    onFechar();
  };

  const handleInverter = () => {
    if (isNevoa) {
      onFechar();
      return;
    }

    const token = tokensLocal.find((t) => t.id === tokenId);
    const novoEstado = token ? !token.invertido : false;

    patchTokenLocal(tokenId!, { invertido: novoEstado });

    // Emite já, sem esperar o PUT: os outros jogadores veem na hora.
    // Se o PUT falhar, o catch emite o estado anterior para desfazer.
    emitirSeConectado(emitirTokenInverted, tokenId!, novoEstado);

    atualizarToken(tokenId!, { invertido: novoEstado })
      .then((resultado) => {
        // atualizarToken não lança erro: falha vem como { ok: false }.
        // Lançar aqui manda a falha para o catch, que já sabe reverter.
        if (!resultado?.ok) {
          throw new Error(resultado?.error || 'Falha ao salvar a inversão');
        }
        feedback(novoEstado ? 'Token invertido' : 'Token normal');
      })
      .catch((err) => {
        console.error('[MenuContextoToken] Erro ao inverter token:', err);
        patchTokenLocal(tokenId!, { invertido: !novoEstado });
        emitirSeConectado(emitirTokenInverted, tokenId!, !novoEstado);
        feedback('Erro ao inverter token', 'error');
      });

    onFechar();
  };

  const handleBloquear = () => {
    if (!isMaster) {
      onFechar();
      return;
    }

    if (isNevoa) {
      const novoEstado = !estaBloqueado;
      despacharUI({ type: 'TOGGLE_CAMADA_LOCK', payload: camadaId });
      feedback(
        novoEstado ? 'Camada bloqueada' : 'Camada desbloqueada',
        novoEstado ? 'warning' : 'success'
      );
      onFechar();
      return;
    }

    const token = tokensLocal.find((t) => t.id === tokenId);
    const novoEstado = token ? !token.bloqueado : false;

    patchTokenLocal(tokenId!, { bloqueado: novoEstado });

    atualizarToken(tokenId!, { bloqueado: novoEstado })
      .then(() => {
        despacharUI({
          type: 'SET_TOKEN_BLOCK',
          payload: { tokenId, bloqueado: novoEstado },
        });
        emitirSeConectado(emitirTokenLockChanged, tokenId!, novoEstado);
        feedback(
          novoEstado ? 'Token bloqueado' : 'Token desbloqueado',
          novoEstado ? 'warning' : 'success'
        );
      })
      .catch((err) => {
        console.error('[MenuContextoToken] Erro ao alterar bloqueio:', err);
        patchTokenLocal(tokenId!, { bloqueado: !novoEstado });
        feedback('Erro ao alterar bloqueio', 'error');
      });

    onFechar();
  };

  const handleDeletar = () => {
    if (isNevoa) {
      if (nevoa) {
        nevoa.deletarCamada(camadaId);
        feedback('Camada deletada');
      }
      onFechar();
      return;
    }

    deletarToken(tokenId!)
      .then((ok) => {
        // deletarToken não lança erro: devolve false quando falha.
        // Lançar aqui manda a falha para o catch, e o token fica onde está.
        if (!ok) {
          throw new Error('O servidor não confirmou a exclusão');
        }
        setTokensLocal((prev) => prev.filter((t) => t.id !== tokenId));
        emitirSeConectado(emitirTokenDeleted, tokenId!);
        feedback('Token deletado');
      })
      .catch((err) => {
        console.error('[MenuContextoToken] Erro ao deletar token:', err);
        feedback('Erro ao deletar token', 'error');
      });
      
    onFechar();
  };

  return (
    <div
      ref={ref}
      style={{
        position: 'fixed',
        top: y,
        left: x,
        backgroundColor: '#2a2a2a',
        border: '1px solid #444',
        borderRadius: '4px',
        boxShadow: '0 2px 10px rgba(0,0,0,0.5)',
        zIndex: 1000,
        minWidth: '180px'
      }}
    >
      <div style={{
        padding: '8px 12px',
        borderBottom: '1px solid #444',
        color: '#aaa',
        fontSize: '12px',
        display: 'flex',
        alignItems: 'center',
        gap: '8px'
      }}>
        <span style={{ color: '#fff', fontWeight: 'bold' }}>
          {isGrupo ? `${grupoSelecionado.length} tokens selecionados` : (isNevoa ? 'Camada de Névoa' : tokenNome)}
        </span>
      </div>

      {isGrupo && isMaster && (
        <>
          <button onClick={handleDeletarGrupo} style={btnStyle}
            onMouseEnter={hoverOn} onMouseLeave={hoverOff}>
            <DeleteIcon sx={{ fontSize: 18, color: '#f44336' }} />
            Excluir {grupoSelecionado.length} tokens
          </button>
          <button onClick={() => handleOcultarGrupo(true)} style={btnStyle}
            onMouseEnter={hoverOn} onMouseLeave={hoverOff}>
            <VisibilityOffIcon sx={{ fontSize: 18 }} />
            Ocultar {grupoSelecionado.length} tokens
          </button>
          <button onClick={() => handleOcultarGrupo(false)} style={btnStyle}
            onMouseEnter={hoverOn} onMouseLeave={hoverOff}>
            <VisibilityIcon sx={{ fontSize: 18 }} />
            Mostrar {grupoSelecionado.length} tokens
          </button>
          <button onClick={() => handleBloquearGrupo(true)} style={btnStyle}
            onMouseEnter={hoverOn} onMouseLeave={hoverOff}>
            <LockIcon sx={{ fontSize: 18 }} />
            Bloquear {grupoSelecionado.length} tokens
          </button>
          <button onClick={() => handleBloquearGrupo(false)} style={btnStyle}
            onMouseEnter={hoverOn} onMouseLeave={hoverOff}>
            <LockOpenIcon sx={{ fontSize: 18 }} />
            Desbloquear {grupoSelecionado.length} tokens
          </button>
        </>
      )}

      {!isGrupo && !isNevoa && (
        <>
          {isMaster && (
            <button
              onClick={handleOcultar}
              style={btnStyle}
              onMouseEnter={hoverOn}
              onMouseLeave={hoverOff}
            >
              {estaOculto ? (
                <VisibilityOffIcon sx={{ fontSize: 18 }} />
              ) : (
                <VisibilityIcon sx={{ fontSize: 18 }} />
              )}
              {textoOcultar}
            </button>
          )}

          <button
            onClick={handleInverter}
            style={btnStyle}
            onMouseEnter={hoverOn}
            onMouseLeave={hoverOff}
          >
            <FlipIcon sx={{ fontSize: 18 }} />
            Inverter
          </button>
        </>
      )}

      {isMaster && (
        <button
          onClick={handleBloquear}
          style={{
            ...btnStyle,
            color: estaBloqueado ? '#4caf50' : '#f9c371ff',
            borderBottom: '1px solid #333',
          }}
          onMouseEnter={hoverOn}
          onMouseLeave={hoverOff}
        >
          {estaBloqueado ? (
            <LockOpenIcon sx={{ fontSize: 18, color: '#4caf50' }} />
          ) : (
            <LockIcon sx={{ fontSize: 18, color: '#ffa726' }} />
          )}
          {isNevoa
            ? (estaBloqueado ? 'Desbloquear camada' : 'Bloquear camada')
            : textoBloquear
          }
        </button>
      )}

      <button
        onClick={handleDeletar}
        style={{
          ...btnStyle,
          borderBottom: 'none',
          color: '#ff6b6b',
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.backgroundColor = '#3a3a3a';
          e.currentTarget.style.color = '#ff8a8a';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.backgroundColor = 'transparent';
          e.currentTarget.style.color = '#ff6b6b';
        }}
      >
        <DeleteIcon sx={{ fontSize: 18 }} />
        {isNevoa ? 'Deletar camada' : 'Deletar token'}
      </button>
    </div>
  );
});

MenuContextoToken.displayName = 'MenuContextoToken';