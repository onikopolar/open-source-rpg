import React from "react";
import VisibilityIcon from '@mui/icons-material/Visibility';
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff';
import LockIcon from '@mui/icons-material/Lock';
import LockOpenIcon from '@mui/icons-material/LockOpen';
import DeleteIcon from '@mui/icons-material/Delete';
import FlipIcon from '@mui/icons-material/Flip';

type Token = any; // substituir pelo tipo real depois

interface MenuContextoTokenProps {
  x: number;
  y: number;
  aberto: boolean;
  onFechar?: () => void;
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
  setTokensLocal?: React.Dispatch<React.SetStateAction<Token[]>>;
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

  const btnStyle: React.CSSProperties = {
    width: '100%', padding: '10px 12px', backgroundColor: 'transparent',
    border: 'none', borderBottom: '1px solid #333', color: '#fff',
    textAlign: 'left', cursor: 'pointer', fontSize: '14px',
    display: 'flex', alignItems: 'center', gap: '12px'
  };
  const hoverOn = (e: React.MouseEvent<HTMLButtonElement>) => e.currentTarget.style.backgroundColor = '#3a3a3a';
  const hoverOff = (e: React.MouseEvent<HTMLButtonElement>) => e.currentTarget.style.backgroundColor = 'transparent';

  const handleDeletarGrupo = () => {
    if (!isMaster || idsDoGrupo.length === 0) { onFechar?.(); return; }
    Promise.all(idsDoGrupo.map(id => deletarToken(id)))
      .then(() => {
        if (setTokensLocal) {
          setTokensLocal(prev => prev.filter(t => !idsDoGrupo.includes(t.id)));
        }
        idsDoGrupo.forEach(id => {
          if (socket?.connected && emitirTokenDeleted) emitirTokenDeleted(id);
        });
        despacharUI({ type: 'SELECT_TOKEN', payload: null });
        despacharUI({ type: 'SET_FEEDBACK', payload: { message: `${idsDoGrupo.length} tokens deletados`, type: 'success' } });
      })
      .catch(() => despacharUI({ type: 'SET_FEEDBACK', payload: { message: 'Erro ao deletar tokens', type: 'error' } }));
    onFechar?.();
  };

  const handleOcultarGrupo = (ocultar: boolean) => {
    if (!isMaster || idsDoGrupo.length === 0) { onFechar?.(); return; }
    idsDoGrupo.forEach(id => {
      atualizarToken(id, { oculto: ocultar }).then(() => {
        despacharUI({ type: 'SET_TOKEN_VISIBILITY', payload: { tokenId: id, oculto: ocultar } });
        if (socket?.connected && emitirTokenVisibilityChanged) emitirTokenVisibilityChanged(id, ocultar);
      }).catch(() => {});
    });
    despacharUI({ type: 'SET_FEEDBACK', payload: { message: ocultar ? 'Tokens ocultados' : 'Tokens visíveis', type: 'success' } });
    onFechar?.();
  };

  const handleBloquearGrupo = (bloquear: boolean) => {
    if (!isMaster || idsDoGrupo.length === 0) { onFechar?.(); return; }
    idsDoGrupo.forEach(id => {
      atualizarToken(id, { bloqueado: bloquear }).then(() => {
        despacharUI({ type: 'SET_TOKEN_BLOCK', payload: { tokenId: id, bloqueado: bloquear } });
        if (socket?.connected && emitirTokenLockChanged) emitirTokenLockChanged(id, bloquear);
      }).catch(() => {});
    });
    if (setTokensLocal) {
      setTokensLocal(prev => prev.map(t => idsDoGrupo.includes(t.id) ? { ...t, bloqueado: bloquear } : t));
    }
    despacharUI({ type: 'SET_FEEDBACK', payload: { message: bloquear ? 'Tokens bloqueados' : 'Tokens desbloqueados', type: 'success' } });
    onFechar?.();
  };

  const handleOcultar = () => {
    if (!isMaster || isNevoa) {
      if (onFechar) onFechar();
      return;
    }

    const novoEstado = !estaOculto;

    atualizarToken(tokenId!, { oculto: novoEstado })
      .then(() => {
        despacharUI({
          type: 'SET_TOKEN_VISIBILITY',
          payload: { tokenId, oculto: novoEstado },
        });
        if (socket?.connected && emitirTokenVisibilityChanged) {
          emitirTokenVisibilityChanged(tokenId!, novoEstado);
        }
        despacharUI({
          type: 'SET_FEEDBACK',
          payload: {
            message: novoEstado ? 'Token ocultado' : 'Token visível',
            type: 'success',
          },
        });
      })
      .catch((err) => {
        console.error('[MenuContextoToken] Erro ao alterar visibilidade:', err);
        despacharUI({
          type: 'SET_FEEDBACK',
          payload: {
            message: 'Erro ao alterar visibilidade',
            type: 'error',
          },
        });
      });

    if (onFechar) onFechar();
  };

  const handleInverter = () => {
    if (isNevoa) {
      if (onFechar) onFechar();
      return;
    }

    const token = tokensLocal.find((t) => t.id === tokenId);
    const novoEstado = token ? !token.invertido : false;

    if (setTokensLocal) {
      setTokensLocal(prev => prev.map(t =>
        t.id === tokenId ? { ...t, invertido: novoEstado } : t
      ));
    }

    if (socket?.connected && emitirTokenInverted) {
      emitirTokenInverted(tokenId!, novoEstado);
    }

    atualizarToken(tokenId!, { invertido: novoEstado })
      .then(() => {
        despacharUI({
          type: 'SET_FEEDBACK',
          payload: {
            message: novoEstado ? 'Token invertido' : 'Token normal',
            type: 'success',
          },
        });
      })
      .catch((err) => {
        console.error('[MenuContextoToken] Erro ao inverter token:', err);
        if (setTokensLocal) {
          setTokensLocal(prev => prev.map(t =>
            t.id === tokenId ? { ...t, invertido: !novoEstado } : t
          ));
        }
        if (socket?.connected && emitirTokenInverted) {
          emitirTokenInverted(tokenId!, !novoEstado);
        }
        despacharUI({
          type: 'SET_FEEDBACK',
          payload: {
            message: 'Erro ao inverter token',
            type: 'error',
          },
        });
      });

    if (onFechar) onFechar();
  };

  const handleBloquear = () => {
    if (!isMaster) {
      if (onFechar) onFechar();
      return;
    }

    if (isNevoa) {
      const novoEstado = !estaBloqueado;
      despacharUI({ type: 'TOGGLE_CAMADA_LOCK', payload: camadaId });
      despacharUI({
        type: 'SET_FEEDBACK',
        payload: {
          message: novoEstado ? 'Camada bloqueada' : 'Camada desbloqueada',
          type: novoEstado ? 'warning' : 'success',
        },
      });
      if (onFechar) onFechar();
      return;
    }

    const token = tokensLocal.find((t) => t.id === tokenId);
    const novoEstado = token ? !token.bloqueado : false;

    if (setTokensLocal) {
      setTokensLocal(prev => prev.map(t =>
        t.id === tokenId ? { ...t, bloqueado: novoEstado } : t
      ));
    }

    atualizarToken(tokenId!, { bloqueado: novoEstado })
      .then(() => {
        despacharUI({
          type: 'SET_TOKEN_BLOCK',
          payload: { tokenId, bloqueado: novoEstado },
        });
        if (socket?.connected && emitirTokenLockChanged) {
          emitirTokenLockChanged(tokenId!, novoEstado);
        }
        despacharUI({
          type: 'SET_FEEDBACK',
          payload: {
            message: novoEstado ? 'Token bloqueado' : 'Token desbloqueado',
            type: novoEstado ? 'warning' : 'success',
          },
        });
      })
      .catch((err) => {
        console.error('[MenuContextoToken] Erro ao alterar bloqueio:', err);
        if (setTokensLocal) {
          setTokensLocal(prev => prev.map(t =>
            t.id === tokenId ? { ...t, bloqueado: !novoEstado } : t
          ));
        }
        despacharUI({
          type: 'SET_FEEDBACK',
          payload: {
            message: 'Erro ao alterar bloqueio',
            type: 'error',
          },
        });
      });

    if (onFechar) onFechar();
  };

  const handleDeletar = () => {
    if (isNevoa) {
      if (nevoa) {
        nevoa.deletarCamada(camadaId);
        despacharUI({
          type: 'SET_FEEDBACK',
          payload: {
            message: 'Camada deletada',
            type: 'success',
          },
        });
      }
      if (onFechar) onFechar();
      return;
    }

    deletarToken(tokenId!)
      .then(() => {
        if (setTokensLocal) {
          setTokensLocal((prev) => prev.filter((t) => t.id !== tokenId));
        }
        if (socket?.connected && emitirTokenDeleted) {
          emitirTokenDeleted(tokenId!);
        }
        despacharUI({
          type: 'SET_FEEDBACK',
          payload: {
            message: 'Token deletado',
            type: 'success',
          },
        });
      })
      .catch((err) => {
        console.error('[MenuContextoToken] Erro ao deletar token:', err);
        despacharUI({
          type: 'SET_FEEDBACK',
          payload: {
            message: 'Erro ao deletar token',
            type: 'error',
          },
        });
      });

    if (onFechar) onFechar();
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