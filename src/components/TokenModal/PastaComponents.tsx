import React, { useRef, useEffect, useState } from "react";
import FolderIcon from "@mui/icons-material/Folder";
import FolderOpenIcon from "@mui/icons-material/FolderOpen";
import EditIcon from "@mui/icons-material/Edit";
import DeleteIcon from "@mui/icons-material/Delete";
import ContentCutIcon from "@mui/icons-material/ContentCut";
import ContentPasteIcon from "@mui/icons-material/ContentPaste";
import ReactDOM from "react-dom";

// === Tipos ===
// Os componentes são apresentacionais. Não conhecem "pasta.itens".
// A árvore é derivada no TokenModal/TokenDesign.

export interface PastaVisualItem {
  id: string;
  nome: string;
  parentId: string | null;
}

export interface TokenVisualItem {
  id: string;
  nome: string | null;
  imageUrl: string | null;
}

// === Ícone de pasta ===
interface IconePastaProps {
  quantidade?: number;
  nome?: string;
  estaAberta?: boolean;
  estaRenomeando?: boolean;
  novoNome?: string;
  onNomeChange?: (valor: string) => void;
  onSalvarRenomeacao?: () => void;
  onCancelarRenomeacao?: () => void;
  inputRef?: React.Ref<HTMLInputElement>;
}

export function IconePasta({
  quantidade = 0,
  nome = "Pasta",
  estaAberta = false,
  estaRenomeando = false,
  novoNome = "",
  onNomeChange = () => {},
  onSalvarRenomeacao = () => {},
  onCancelarRenomeacao = () => {},
  inputRef = null,
}: IconePastaProps) {
  const containerStyle: React.CSSProperties = {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    width: "100%",
    height: "100%",
    cursor: estaRenomeando ? "default" : "pointer",
  };

  const nomeStyle: React.CSSProperties = {
    marginTop: "8px",
    fontSize: "12px",
    fontWeight: 600,
    textAlign: "center",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    width: "100%",
    color: "#e6e9f0",
    textShadow: "0 1px 2px rgba(0,0,0,0.3)",
  };

  const inputStyle: React.CSSProperties = {
    marginTop: "8px",
    padding: "6px 8px",
    width: "90%",
    fontSize: "12px",
    fontWeight: 600,
    textAlign: "center",
    backgroundColor: "#fff",
    color: "#000",
    border: "2px solid #5b8cff",
    borderRadius: "6px",
    outline: "none",
    fontFamily: "inherit",
  };

  const badgeStyle: React.CSSProperties = {
    position: "absolute",
    top: "-6px",
    right: "-6px",
    backgroundColor: "#5b8cff",
    color: "white",
    fontSize: "11px",
    fontWeight: "bold",
    minWidth: "20px",
    height: "20px",
    borderRadius: "10px",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "0 5px",
    border: "2px solid #1a1f27",
    boxShadow: "0 2px 4px rgba(0,0,0,0.3)",
    zIndex: 2,
  };

  const iconeContainerStyle: React.CSSProperties = {
    position: "relative",
    display: "inline-block",
  };

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") onSalvarRenomeacao();
    else if (event.key === "Escape") onCancelarRenomeacao();
  }

  const FolderComp = estaAberta ? FolderOpenIcon : FolderIcon;

  return (
    <div style={containerStyle}>
      <div style={iconeContainerStyle}>
        <FolderComp
          sx={{
            fontSize: 70,
            color: "#FFD966",
            filter: "drop-shadow(2px 4px 6px rgba(0,0,0,0.3))",
          }}
        />
        {quantidade > 0 && (
          <span style={badgeStyle}>{quantidade > 99 ? "99+" : quantidade}</span>
        )}
      </div>

      {estaRenomeando ? (
        <input
          ref={inputRef}
          type="text"
          value={novoNome}
          onChange={(e) => onNomeChange(e.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={onSalvarRenomeacao}
          style={inputStyle}
          autoFocus
        />
      ) : (
        <div style={nomeStyle}>{nome}</div>
      )}
    </div>
  );
}

// === Menu contextual ===
interface MenuContextualPastaProps {
  x: number;
  y: number;
  rotuloExcluir?: string;
  onRenomear?: () => void;
  onRecortar?: () => void;
  onColar?: () => void;
  onExcluir?: () => void;
  onFechar?: () => void;
}

const menuButtonBase: React.CSSProperties = {
  padding: "10px 16px",
  cursor: "pointer",
  fontSize: "14px",
  transition: "all 0.2s",
  display: "flex",
  alignItems: "center",
  gap: "8px",
  width: "100%",
  border: "none",
  background: "transparent",
  textAlign: "left",
  fontWeight: 500,
};

const dividerStyle: React.CSSProperties = {
  height: "1px",
  backgroundColor: "#3a4050",
  margin: "4px 0",
};

export function MenuContextualPasta({
  x,
  y,
  rotuloExcluir,
  onRenomear,
  onRecortar,
  onColar,
  onExcluir,
  onFechar,
}: MenuContextualPastaProps) {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [position, setPosition] = useState({ top: y, left: x });

  // Estabiliza onFechar para não recriar listeners a cada render do pai.
  const onFecharRef = useRef(onFechar);
  useEffect(() => {
    onFecharRef.current = onFechar;
  });

  // Reposiciona quando estoura viewport
  useEffect(() => {
    function ajustarPosicao() {
      if (!menuRef.current) return;
      const rect = menuRef.current.getBoundingClientRect();
      let top = y;
      let left = x;
      if (left + rect.width > window.innerWidth) left = window.innerWidth - rect.width - 10;
      if (left < 10) left = 10;
      if (top + rect.height > window.innerHeight) top = window.innerHeight - rect.height - 10;
      if (top < 10) top = 10;
      setPosition({ top, left });
    }
    ajustarPosicao();
    window.addEventListener("resize", ajustarPosicao);
    window.addEventListener("scroll", ajustarPosicao, true);
    return () => {
      window.removeEventListener("resize", ajustarPosicao);
      window.removeEventListener("scroll", ajustarPosicao, true);
    };
  }, [x, y]);

  // Fecha ao clicar fora ou Escape. Preserva o overflow original.
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        onFecharRef.current?.();
      }
    }
    function handleEscapeKey(event: KeyboardEvent) {
      if (event.key === "Escape") onFecharRef.current?.();
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscapeKey);

    const overflowAnterior = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscapeKey);
      document.body.style.overflow = overflowAnterior;
    };
  }, []);

  const temAlgum = onRenomear || onRecortar || onColar || onExcluir;
  if (!temAlgum) return null;

  const temColarOuRecortar = !!(onRecortar || onColar);
  const temRenomear = !!onRenomear;
  const temExcluir = !!onExcluir;

  const menuContent = (
    <div
      ref={menuRef}
      style={{
        position: "fixed",
        top: position.top,
        left: position.left,
        backgroundColor: "#1e232c",
        border: "1px solid #3a4050",
        borderRadius: "8px",
        boxShadow: "0 10px 25px rgba(0,0,0,0.5)",
        padding: "4px 0",
        minWidth: "180px",
        zIndex: 999999,
        animation: "menuFadeIn 0.15s ease",
      }}
    >
      <style>{`
        @keyframes menuFadeIn {
          from { opacity: 0; transform: scale(0.95); }
          to { opacity: 1; transform: scale(1); }
        }
      `}</style>

      {temRenomear && (
        <button
          style={{ ...menuButtonBase, color: "#e6e9f0" }}
          onClick={(event) => {
            event.stopPropagation();
            onRenomear?.();
            onFecharRef.current?.();
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.backgroundColor = "#2a3440";
            e.currentTarget.style.color = "#fff";
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.backgroundColor = "transparent";
            e.currentTarget.style.color = "#e6e9f0";
          }}
        >
          <EditIcon fontSize="small" /> Renomear
        </button>
      )}

      {temColarOuRecortar && (
        <>
          {temRenomear && <div style={dividerStyle} />}
          <button
            style={{ ...menuButtonBase, color: "#5b8cff" }}
            onClick={(event) => {
              event.stopPropagation();
              if (onColar) onColar();
              else if (onRecortar) onRecortar();
              onFecharRef.current?.();
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = "#2a3a50";
              e.currentTarget.style.color = "#8ab4ff";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = "transparent";
              e.currentTarget.style.color = "#5b8cff";
            }}
          >
            {onColar ? (
              <>
                <ContentPasteIcon fontSize="small" /> Colar
              </>
            ) : (
              <>
                <ContentCutIcon fontSize="small" /> Recortar
              </>
            )}
          </button>
        </>
      )}

      {temExcluir && (
        <>
          {(temRenomear || temColarOuRecortar) && <div style={dividerStyle} />}
          <button
            style={{ ...menuButtonBase, color: "#ff8a8a" }}
            onClick={(event) => {
              event.stopPropagation();
              onExcluir?.();
              onFecharRef.current?.();
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = "#4a2c2c";
              e.currentTarget.style.color = "#ffb0b0";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = "transparent";
              e.currentTarget.style.color = "#ff8a8a";
            }}
          >
            <DeleteIcon fontSize="small" /> {rotuloExcluir ?? "Excluir"}
          </button>
        </>
      )}
    </div>
  );

  return ReactDOM.createPortal(menuContent, document.body);
}

// === Pasta visual ===
interface PastaVisualProps {
  pasta: PastaVisualItem;
  quantidade?: number;
  estaRenomeando: boolean;
  novoNome: string;
  onNomeChange: (valor: string) => void;
  onSalvarRenomeacao: () => void;
  onCancelarRenomeacao: () => void;
  onAbrirPasta?: () => void;
  onContextMenu?: (dados: { x: number; y: number }) => void;
  onDragStart?: (e: React.DragEvent) => void;
  onDragOver?: (e: React.DragEvent) => void;
  onDrop?: (e: React.DragEvent) => void;
}

export function PastaVisual({
  pasta,
  quantidade = 0,
  estaRenomeando,
  novoNome,
  onNomeChange,
  onSalvarRenomeacao,
  onCancelarRenomeacao,
  onAbrirPasta,
  onContextMenu,
  onDragStart,
  onDragOver,
  onDrop,
}: PastaVisualProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isHovered, setIsHovered] = useState(false);

  useEffect(() => {
    if (estaRenomeando && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [estaRenomeando]);

  function handleContextMenu(event: React.MouseEvent) {
    event.preventDefault();
    event.stopPropagation();
    onContextMenu?.({ x: event.clientX, y: event.clientY });
  }

  function handleClick(event: React.MouseEvent) {
    event.stopPropagation();
    if (estaRenomeando) return;
    onAbrirPasta?.();
  }

  function handleDragStart(event: React.DragEvent) {
    event.stopPropagation();
    if (estaRenomeando) {
      event.preventDefault();
      return;
    }
    // Payload é responsabilidade do caller (TokenDesign).
    onDragStart?.(event);
  }

  function handleDragOver(event: React.DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = "move";
    onDragOver?.(event);
  }

  function handleDrop(event: React.DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    onDrop?.(event);
  }

  const containerStyle: React.CSSProperties = {
    border: estaRenomeando
      ? "2px solid #5b8cff"
      : isHovered
        ? "1px solid #7a9eb3"
        : "1px solid #3a4050",
    borderRadius: "12px",
    padding: "12px",
    textAlign: "center",
    backgroundColor: estaRenomeando ? "#2a3440" : "#252b35",
    cursor: estaRenomeando ? "default" : "grab",
    transition: "all 0.2s ease",
    position: "relative",
    opacity: estaRenomeando ? 0.95 : 1,
    boxShadow: estaRenomeando
      ? "0 0 12px rgba(91,140,255,0.5)"
      : isHovered
        ? "0 8px 16px rgba(0,0,0,0.3)"
        : "0 4px 8px rgba(0,0,0,0.2)",
    width: "100%",
    height: "100%",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
  };

  return (
    <div
      style={containerStyle}
      onClick={handleClick}
      onContextMenu={handleContextMenu}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      draggable={!estaRenomeando}
    >
      <IconePasta
        quantidade={quantidade}
        nome={pasta.nome}
        estaAberta={false}
        estaRenomeando={estaRenomeando}
        novoNome={novoNome}
        onNomeChange={onNomeChange}
        onSalvarRenomeacao={onSalvarRenomeacao}
        onCancelarRenomeacao={onCancelarRenomeacao}
        inputRef={inputRef}
      />
    </div>
  );
}

// === Token visual ===
interface TokenVisualProps {
  token: TokenVisualItem;
  estaRenomeando: boolean;
  novoNome: string;
  onNomeChange: (valor: string) => void;
  onSalvarRenomeacao: () => void;
  onCancelarRenomeacao: () => void;
  onContextMenu?: (dados: { x: number; y: number }) => void;
  onDragStart?: (e: React.DragEvent) => void;
  onDragOver?: (e: React.DragEvent) => void;
  onDrop?: (e: React.DragEvent) => void;
  opacity?: number;
}

export function TokenVisual({
  token,
  estaRenomeando,
  novoNome,
  onNomeChange,
  onSalvarRenomeacao,
  onCancelarRenomeacao,
  onContextMenu,
  onDragStart,
  onDragOver,
  onDrop,
  opacity,
}: TokenVisualProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isHovered, setIsHovered] = useState(false);

  useEffect(() => {
    if (estaRenomeando && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [estaRenomeando]);

  function handleContextMenu(event: React.MouseEvent) {
    event.preventDefault();
    event.stopPropagation();
    onContextMenu?.({ x: event.clientX, y: event.clientY });
  }

  function handleDragStart(event: React.DragEvent) {
    event.stopPropagation();
    if (estaRenomeando) {
      event.preventDefault();
      return;
    }
    onDragStart?.(event);
  }

  function handleDragOver(event: React.DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = "move";
    onDragOver?.(event);
  }

  function handleDrop(event: React.DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    onDrop?.(event);
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") onSalvarRenomeacao();
    else if (event.key === "Escape") onCancelarRenomeacao();
  }

  const containerStyle: React.CSSProperties = {
    border: estaRenomeando
      ? "2px solid #5b8cff"
      : isHovered
        ? "1px solid #7a9eb3"
        : "1px solid #3a4050",
    borderRadius: "12px",
    padding: "12px",
    textAlign: "center",
    backgroundColor: estaRenomeando ? "#2a3440" : "#252b35",
    cursor: estaRenomeando ? "default" : "grab",
    transition: "all 0.2s ease",
    position: "relative",
    opacity: opacity ?? (estaRenomeando ? 0.95 : 1),
    boxShadow: estaRenomeando
      ? "0 0 12px rgba(91,140,255,0.5)"
      : isHovered
        ? "0 8px 16px rgba(0,0,0,0.3)"
        : "0 4px 8px rgba(0,0,0,0.2)",
    width: "100%",
    height: "100%",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
  };

  const inputStyle: React.CSSProperties = {
    marginTop: "8px",
    padding: "6px 8px",
    width: "90%",
    fontSize: "12px",
    fontWeight: 600,
    textAlign: "center",
    backgroundColor: "#fff",
    color: "#000",
    border: "2px solid #5b8cff",
    borderRadius: "6px",
    outline: "none",
    fontFamily: "inherit",
  };

  const nomeStyle: React.CSSProperties = {
    marginTop: "8px",
    fontSize: "12px",
    fontWeight: 600,
    textAlign: "center",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    width: "100%",
    color: "#e6e9f0",
    textShadow: "0 1px 2px rgba(0,0,0,0.3)",
  };

  return (
    <div
      style={containerStyle}
      onContextMenu={handleContextMenu}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      draggable={!estaRenomeando}
    >
      {token.imageUrl ? (
        <img
          src={token.imageUrl}
          alt={token.nome ?? ""}
          style={{
            width: 70,
            height: 70,
            objectFit: "cover",
            borderRadius: 8,
            boxShadow: "0 2px 4px rgba(0,0,0,0.3)",
            pointerEvents: "none",
            opacity: estaRenomeando ? 0.8 : 1,
          }}
        />
      ) : (
        <div
          style={{
            width: 70,
            height: 70,
            borderRadius: 8,
            background: "#1e232c",
            border: "1px dashed #4a5568",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "#7e8a9a",
            fontSize: 11,
            pointerEvents: "none",
          }}
        >
          sem imagem
        </div>
      )}

      {estaRenomeando ? (
        <input
          ref={inputRef}
          type="text"
          value={novoNome}
          onChange={(e) => onNomeChange(e.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={onSalvarRenomeacao}
          style={inputStyle}
          autoFocus
        />
      ) : (
        <div style={nomeStyle}>{token.nome ?? "—"}</div>
      )}
    </div>
  );
}