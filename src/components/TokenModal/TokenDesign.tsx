import React, { useState, useMemo, useEffect } from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import Tabs from "@mui/material/Tabs";
import Tab from "@mui/material/Tab";
import FolderIcon from "@mui/icons-material/Folder";
import FolderOpenIcon from "@mui/icons-material/FolderOpen";
import { PastaVisual, TokenVisual, MenuContextualPasta } from "./PastaComponents";
import DragDropSystem from "../../utils/DragDropSystem";
import type { TokenTemplate, TokenFolder, TokenClipboard } from "./TokenModal";

interface TokenDesignProps {
  isOpen: boolean;
  onClose: () => void;
  tokens: TokenTemplate[];
  folders: TokenFolder[];
  pastaAtual: TokenFolder | null;
  pastaAtualId: string | null;
  podeVoltar: boolean;
  loading: boolean;
  erro: string | null;
  abrirPasta: (id: string) => void;
  voltarPasta: () => void;
  renomearToken: (id: string, nome: string) => Promise<void>;
  excluirToken: (id: string) => Promise<void>;
  moverToken: (id: string, folderId: string | null) => Promise<void>;
  copiarToken: (id: string) => void;
  colarToken: (folderId: string | null) => Promise<void>;
  tokenClipboard: TokenClipboard;
  criarPasta: (nome: string, parentId: string | null) => Promise<string | null>;
  renomearPasta: (id: string, nome: string) => Promise<void>;
  excluirPasta: (id: string) => Promise<void>;
  moverPasta: (id: string, parentId: string | null) => Promise<void>;
  uploadToken: (args: { nome: string; imageUrl: string | null; folderId: string | null }) => Promise<void>;
  modalRef: React.RefObject<HTMLDivElement | null>;
  pastaModalRef: React.RefObject<HTMLDivElement | null>;
}

type MenuState = {
  x: number;
  y: number;
  item?: { tipo: "token" | "pasta"; id: string };
  targetFolderId?: string | null;
} | null;

type RenameState = { tipo: "token" | "pasta"; id: string } | null;

const GRID_SX = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fill, minmax(90px, 1fr))",
  gap: 1.5,
  p: 1,
};

const PANEL_SX = {
  position: "absolute",
  top: 12,
  left: 68,
  bottom: 12,
  width: 270,
  bgcolor: "#1a1f27",
  boxShadow: "4px 8px 32px rgba(0,0,0,0.55)",
  borderRadius: 3,
  border: "1px solid #3a4050",
  overflow: "hidden",
  display: "flex",
  flexDirection: "column",
};

const HEADER_SX = {
  background: "linear-gradient(135deg, #2a313c 0%, #1f252e 100%)",
  borderBottom: "1px solid #3f4b5a",
  px: 2,
  py: 1.5,
  display: "flex",
  alignItems: "center",
  gap: 1,
};

const CONTENT_SX = {
  flex: 1,
  overflowY: "auto",
  p: 1.5,
  bgcolor: "#1e232c",
};

const SCROLLBAR_SX = {
  "&::-webkit-scrollbar": { width: "6px" },
  "&::-webkit-scrollbar-track": { background: "#2a313c", borderRadius: "10px" },
  "&::-webkit-scrollbar-thumb": {
    background: "#4a5568",
    borderRadius: "10px",
    "&:hover": { background: "#5b8cff" },
  },
};

function EmptyState({
  icon: Icon,
  title,
  subtitle,
  small,
}: {
  icon: React.ElementType;
  title: string;
  subtitle?: string;
  small?: boolean;
}) {
  return (
    <Box sx={{ textAlign: "center", py: small ? 4 : 6, px: 3, color: "#7e8a9a" }}>
      <Icon sx={{ fontSize: small ? 48 : 64, color: "#4a5568", mb: small ? 1 : 2 }} />
      <Typography variant={small ? "body2" : "body1"} sx={{ color: "#e6e9f0", fontWeight: 500, mb: 0.5 }}>
        {title}
      </Typography>
      {subtitle && <Typography variant="caption">{subtitle}</Typography>}
    </Box>
  );
}

export default function TokenDesign(props: TokenDesignProps) {
  const {
    isOpen,
    tokens,
    folders,
    pastaAtual,
    pastaAtualId,
    loading,
    erro,
    abrirPasta,
    voltarPasta,
    renomearToken,
    excluirToken,
    moverToken,
    copiarToken,
    colarToken,
    tokenClipboard,
    criarPasta,
    renomearPasta,
    excluirPasta,
    moverPasta,
    uploadToken,
    modalRef,
    pastaModalRef,
  } = props;

  const [activeTab, setActiveTab] = useState(0);
  const [menu, setMenu] = useState<MenuState>(null);
  const [rename, setRename] = useState<RenameState>(null);
  const [renameValue, setRenameValue] = useState("");

  const [uploadedUrl, setUploadedUrl] = useState<string | null>(null);
  const [urlExterna, setUrlExterna] = useState("");
  const [nomeNovoToken, setNomeNovoToken] = useState("");
  const [uploadLoading, setUploadLoading] = useState(false);

  // Isola o painel raiz do tabletop por baixo. Sem isso, wheel/mousedown
  // borbulham, o tabletop chama preventDefault, e scroll + drag-start morrem.
  useEffect(() => {
    const el = modalRef?.current;
    if (!el) return;
    DragDropSystem.isolateElement(el);
    return () => DragDropSystem.releaseElement(el);
  }, [modalRef]);

  // Mesma coisa no painel de subpasta, que é montado condicionalmente.
  useEffect(() => {
    const el = pastaModalRef?.current;
    if (!el) return;
    DragDropSystem.isolateElement(el);
    return () => DragDropSystem.releaseElement(el);
  }, [pastaModalRef, pastaAtual?.id]);

  const imagemSelecionada = urlExterna.trim() || uploadedUrl;

  const foldersHere = useMemo(
    () => folders.filter((f) => f.parentId === pastaAtualId),
    [folders, pastaAtualId]
  );
  const tokensHere = useMemo(
    () => tokens.filter((t) => t.folderId === pastaAtualId),
    [tokens, pastaAtualId]
  );
  const itensOrdenados = useMemo(() => [...foldersHere, ...tokensHere], [foldersHere, tokensHere]);

  const contarItens = (folderId: string) =>
    folders.filter((f) => f.parentId === folderId).length +
    tokens.filter((t) => t.folderId === folderId).length;

  const isDescendant = (id: string, ancestorId: string): boolean => {
    const visited = new Set<string>();
    let cur = folders.find((f) => f.id === id);
    while (cur?.parentId && !visited.has(cur.parentId)) {
      if (cur.parentId === ancestorId) return true;
      visited.add(cur.parentId);
      cur = folders.find((f) => f.id === cur!.parentId);
    }
    return false;
  };

  const closeMenu = () => setMenu(null);

  const openEmptyMenu = (e: React.MouseEvent, folderId: string | null) => {
    e.preventDefault();
    e.stopPropagation();
    setMenu({ x: e.clientX, y: e.clientY, targetFolderId: folderId });
  };

  const beginRename = (tipo: "token" | "pasta", id: string) => {
    const atual =
      tipo === "token" ? tokens.find((t) => t.id === id) : folders.find((f) => f.id === id);
    setRename({ tipo, id });
    setRenameValue(atual?.nome ?? "");
    closeMenu();
  };

  const submitRename = async () => {
    if (!rename) return;
    const novo = renameValue.trim();
    if (!novo) {
      setRename(null);
      return;
    }
    if (rename.tipo === "token") await renomearToken(rename.id, novo);
    else await renomearPasta(rename.id, novo);
    setRename(null);
    setRenameValue("");
  };

  const cancelRename = () => {
    setRename(null);
    setRenameValue("");
  };

  const onItemDragStart = (
    e: React.DragEvent,
    item: { tipo: "token" | "pasta"; id: string; nome: string | null }
  ) => {
    const payload: any = {
      source: "library",
      tipo: item.tipo,
      id: item.id,
      nome: item.nome,
    };
    if (item.tipo === "token") {
      const t = tokens.find((x) => x.id === item.id);
      if (t) {
        // parentId: id — compat com o handler do tabletop que usa este campo
        //   para criar instância em vez de template.
        payload.parentId = t.id;
        payload.tokenId = t.tokenId;
        // imagemUrl: nome legado consumido pelo tabletop.
        // imageUrl:  nome moderno (schema atual).
        payload.imagemUrl = t.imageUrl;
        payload.imageUrl = t.imageUrl;
        payload.larguraOriginal = t.larguraOriginal;
        payload.alturaOriginal = t.alturaOriginal;
        payload.mimeType = t.mimeType;
      }
    }
    e.dataTransfer.setData("application/json", JSON.stringify(payload));
    e.dataTransfer.effectAllowed = "copyMove";
  };

  const dropIntoFolder = async (e: React.DragEvent, folderId: string | null) => {
    e.preventDefault();
    e.stopPropagation();
    let dados: any;
    try {
      dados = JSON.parse(e.dataTransfer.getData("application/json"));
    } catch {
      return;
    }
    if (!dados?.id || dados.source !== "library") return;
    if (dados.tipo === "token") {
      await moverToken(dados.id, folderId);
    } else if (dados.tipo === "pasta") {
      if (dados.id === folderId) return;
      if (folderId && isDescendant(folderId, dados.id)) return;
      const atual = folders.find((f) => f.id === dados.id);
      if (atual?.parentId === folderId) return;
      await moverPasta(dados.id, folderId);
    }
  };

  const dropOnTokenTile = async (e: React.DragEvent, targetTokenId: string) => {
    e.preventDefault();
    e.stopPropagation();
    let dados: any;
    try {
      dados = JSON.parse(e.dataTransfer.getData("application/json"));
    } catch {
      return;
    }
    if (!dados?.id || dados.source !== "library" || dados.tipo !== "token") return;
    if (dados.id === targetTokenId) return;

    const novoFolderId = await criarPasta("Nova subpasta", pastaAtualId);
    if (!novoFolderId) return;
    await moverToken(dados.id, novoFolderId);
    await moverToken(targetTokenId, novoFolderId);
    abrirPasta(novoFolderId);
  };

  const fazerUploadArquivo = async (arquivo: File) => {
    setUploadLoading(true);
    try {
      const formData = new FormData();
      formData.append("file", arquivo);
      const response = await fetch("/api/upload/token", { method: "POST", body: formData });
      const data = await response.json();
      if (response.ok) {
        setUploadedUrl(data.url);
        setUrlExterna("");
      }
    } catch {
      /* erro visivel via props.erro do pai */
    } finally {
      setUploadLoading(false);
    }
  };

  const salvarNovoToken = async () => {
    if (!imagemSelecionada || !nomeNovoToken.trim()) return;
    await uploadToken({
      nome: nomeNovoToken.trim(),
      imageUrl: imagemSelecionada,
      folderId: pastaAtualId,
    });
    setUploadedUrl(null);
    setUrlExterna("");
    setNomeNovoToken("");
    setActiveTab(0);
  };

  const renderMenu = () => {
    if (!menu) return null;
    const item = menu.item;

    const rotuloExcluir =
      item?.tipo === "token" ? "Excluir token" : item?.tipo === "pasta" ? "Excluir pasta" : undefined;

    return (
      <MenuContextualPasta
        x={menu.x}
        y={menu.y}
        rotuloExcluir={rotuloExcluir}
        onRenomear={
          item
            ? () => {
              beginRename(item.tipo, item.id);
            }
            : undefined
        }
        onRecortar={
          item?.tipo === "token"
            ? () => {
              copiarToken(item.id);
              closeMenu();
            }
            : undefined
        }
        onColar={
          tokenClipboard && !item
            ? async () => {
              await colarToken(menu.targetFolderId ?? null);
              closeMenu();
            }
            : undefined
        }
        onExcluir={
          item
            ? async () => {
              if (item.tipo === "token") await excluirToken(item.id);
              else await excluirPasta(item.id);
              closeMenu();
            }
            : undefined
        }
        onFechar={closeMenu}
      />
    );
  };

  const renderFolderPanel = () => {
    if (!pastaAtual) return null;
    return (
      <Box
        ref={pastaModalRef}
        sx={{ ...PANEL_SX, zIndex: 101 }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => dropIntoFolder(e, pastaAtual.id)}
        onClick={closeMenu}
        onContextMenu={(e) => openEmptyMenu(e, pastaAtual.id)}
      >
        <Box sx={HEADER_SX}>
          <Button
            onClick={voltarPasta}
            variant="text"
            sx={{ minWidth: "auto", color: "#a0a8b8", fontSize: 18, p: 0.5, "&:hover": { color: "#fff" } }}
          >
            {"<"}
          </Button>
          <FolderIcon sx={{ color: "#5b8cff", fontSize: 20 }} />
          <Typography variant="subtitle1" noWrap sx={{ color: "#e6e9f0", fontWeight: 600, flex: 1 }}>
            {pastaAtual.nome}
          </Typography>
        </Box>

        <Box sx={{ ...CONTENT_SX, ...SCROLLBAR_SX }}>
          {itensOrdenados.length === 0 ? (
            <EmptyState icon={FolderOpenIcon} title="Pasta vazia" subtitle="Arraste itens para ca" small />
          ) : (
            <>
              <Typography sx={{ color: "#b0b8c8", fontSize: 12, mb: 1.5, ml: 0.5 }}>
                {itensOrdenados.length} ite{itensOrdenados.length !== 1 ? "ns" : "m"}
              </Typography>
              <Box sx={GRID_SX}>
                {itensOrdenados.map((item) => {
                  if ("parentId" in item) {
                    const folder = item as TokenFolder;
                    const emRenomeacao = rename?.tipo === "pasta" && rename.id === folder.id;
                    return (
                      <PastaVisual
                        key={folder.id}
                        pasta={folder}
                        quantidade={contarItens(folder.id)}
                        estaRenomeando={emRenomeacao}
                        novoNome={emRenomeacao ? renameValue : ""}
                        onNomeChange={setRenameValue}
                        onSalvarRenomeacao={submitRename}
                        onCancelarRenomeacao={cancelRename}
                        onAbrirPasta={() => abrirPasta(folder.id)}
                        onContextMenu={({ x, y }) => {
                          closeMenu();
                          setMenu({ x, y, item: { tipo: "pasta", id: folder.id } });
                        }}
                        onDragStart={(e) => onItemDragStart(e, { tipo: "pasta", id: folder.id, nome: folder.nome })}
                        onDragOver={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                        }}
                        onDrop={(e) => dropIntoFolder(e, folder.id)}
                      />
                    );
                  }

                  const token = item as TokenTemplate;
                  const emRenomeacao = rename?.tipo === "token" && rename.id === token.id;
                  return (
                    <TokenVisual
                      key={token.id}
                      token={token}
                      opacity={tokenClipboard?.id === token.id ? 0.35 : undefined}
                      estaRenomeando={emRenomeacao}
                      novoNome={emRenomeacao ? renameValue : ""}
                      onNomeChange={setRenameValue}
                      onSalvarRenomeacao={submitRename}
                      onCancelarRenomeacao={cancelRename}
                      onContextMenu={({ x, y }) => {
                        closeMenu();
                        setMenu({ x, y, item: { tipo: "token", id: token.id } });
                      }}
                      onDragStart={(e) => onItemDragStart(e, { tipo: "token", id: token.id, nome: token.nome })}
                      onDragOver={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                      }}
                      onDrop={(e) => dropOnTokenTile(e, token.id)}
                    />
                  );
                })}
              </Box>
            </>
          )}
        </Box>
      </Box>
    );
  };

  const renderRootPanel = () => {
    const emRenomeacao = (tipo: "token" | "pasta", id: string) =>
      rename?.tipo === tipo && rename.id === id;

    return (
      <Box
        ref={modalRef}
        sx={{
          ...PANEL_SX,
          pointerEvents: isOpen ? "auto" : "none",
          zIndex: 100,
          transform: isOpen ? "translateX(0)" : "translateX(calc(-100% - 20px))",
          opacity: isOpen ? 1 : 0,
          transition: "transform 0.25s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.2s ease",
        }}
        onClick={closeMenu}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => dropIntoFolder(e, pastaAtualId)}
        onContextMenu={(e) => openEmptyMenu(e, pastaAtualId)}
      >
        <Box sx={HEADER_SX}>
          <FolderIcon sx={{ color: "#5b8cff" }} />
          <Typography variant="subtitle1" sx={{ color: "#e6e9f0", fontWeight: 600, letterSpacing: "0.5px" }}>
            Biblioteca de Tokens
          </Typography>
        </Box>

        <Tabs
          value={activeTab}
          onChange={(_, v) => setActiveTab(v)}
          sx={{
            minHeight: 40,
            px: 1,
            pt: 0.5,
            bgcolor: "#1e232c",
            "& .MuiTab-root": {
              color: "#a0a8b8",
              fontWeight: 600,
              textTransform: "none",
              fontSize: 13,
              minHeight: 36,
              minWidth: "auto",
              px: 2,
              "&.Mui-selected": { color: "#5b8cff", fontWeight: 700 },
            },
            "& .MuiTabs-indicator": { bgcolor: "#5b8cff", height: 2, borderRadius: "2px 2px 0 0" },
          }}
        >
          <Tab label="Biblioteca" />
          <Tab label="Importar" />
        </Tabs>

        <Box sx={{ ...CONTENT_SX, ...SCROLLBAR_SX }}>
          {erro && (
            <Typography sx={{ color: "#ff8080", fontSize: 12, mb: 1, p: 1, bgcolor: "#3a2020", borderRadius: 1 }}>
              {erro}
            </Typography>
          )}

          {activeTab === 0 && (
            <>
              {loading && itensOrdenados.length === 0 ? (
                <EmptyState icon={FolderIcon} title="Carregando..." />
              ) : itensOrdenados.length === 0 ? (
                <Box
                  sx={{
                    color: "#a0a8b8",
                    textAlign: "center",
                    py: 3,
                    px: 2,
                    backgroundColor: "#252b35",
                    borderRadius: 3,
                    border: "1px dashed #4a5568",
                  }}
                >
                  <EmptyState
                    icon={FolderOpenIcon}
                    title="Nenhum item"
                    subtitle='Importe um token na aba "Importar"'
                  />
                </Box>
              ) : (
                <>
                  <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 2, px: 1 }}>
                    <Typography
                      sx={{
                        color: "#b0b8c8",
                        fontWeight: 600,
                        fontSize: 14,
                        textTransform: "uppercase",
                        letterSpacing: "0.5px",
                      }}
                    >
                      {pastaAtual ? pastaAtual.nome : "Biblioteca"} • {itensOrdenados.length} ite
                      {itensOrdenados.length !== 1 ? "ns" : "m"}
                    </Typography>
                  </Box>
                  <Box sx={GRID_SX}>
                    {itensOrdenados.map((item) => {
                      if ("parentId" in item) {
                        const folder = item as TokenFolder;
                        const emRen = emRenomeacao("pasta", folder.id);
                        return (
                          <PastaVisual
                            key={folder.id}
                            pasta={folder}
                            quantidade={contarItens(folder.id)}
                            estaRenomeando={emRen}
                            novoNome={emRen ? renameValue : ""}
                            onNomeChange={setRenameValue}
                            onSalvarRenomeacao={submitRename}
                            onCancelarRenomeacao={cancelRename}
                            onAbrirPasta={() => abrirPasta(folder.id)}
                            onContextMenu={({ x, y }) => {
                              closeMenu();
                              setMenu({ x, y, item: { tipo: "pasta", id: folder.id } });
                            }}
                            onDragStart={(e) => onItemDragStart(e, { tipo: "pasta", id: folder.id, nome: folder.nome })}
                            onDragOver={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                            }}
                            onDrop={(e) => dropIntoFolder(e, folder.id)}
                          />
                        );
                      }
                      const token = item as TokenTemplate;
                      const emRen = emRenomeacao("token", token.id);
                      return (
                        <TokenVisual
                          key={token.id}
                          token={token}
                          opacity={tokenClipboard?.id === token.id ? 0.35 : undefined}
                          estaRenomeando={emRen}
                          novoNome={emRen ? renameValue : ""}
                          onNomeChange={setRenameValue}
                          onSalvarRenomeacao={submitRename}
                          onCancelarRenomeacao={cancelRename}
                          onContextMenu={({ x, y }) => {
                            closeMenu();
                            setMenu({ x, y, item: { tipo: "token", id: token.id } });
                          }}
                          onDragStart={(e) => onItemDragStart(e, { tipo: "token", id: token.id, nome: token.nome })}
                          onDragOver={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                          }}
                          onDrop={(e) => dropOnTokenTile(e, token.id)}
                        />
                      );
                    })}
                  </Box>
                </>
              )}
            </>
          )}

          {activeTab === 1 && (
            <Box sx={{ p: 1.5 }}>
              <Typography sx={{ color: "#e6e9f0", mb: 1.5, fontWeight: 600, fontSize: 14 }}>
                Importar Nova Imagem
              </Typography>
              <Box sx={{ backgroundColor: "#252b35", borderRadius: 3, p: 2, border: "1px solid #3a4050" }}>
                <Typography sx={{ color: "#b0b8c8", mb: 1.5, fontSize: 13, fontWeight: 500 }}>
                  Opcao 1: Upload de arquivo
                </Typography>
                <input
                  key={uploadedUrl ?? "vazio"}
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const arquivo = e.target.files?.[0];
                    if (arquivo) fazerUploadArquivo(arquivo);
                  }}
                  style={{
                    width: "100%",
                    padding: 10,
                    backgroundColor: "#1e232c",
                    color: "#b0b8c8",
                    border: "2px dashed #4a5568",
                    borderRadius: 8,
                    cursor: "pointer",
                    fontSize: 13,
                    marginBottom: 18,
                  }}
                  disabled={uploadLoading}
                />
                {uploadLoading && (
                  <Typography sx={{ color: "#5b8cff", textAlign: "center", my: 2 }}>
                    Enviando imagem...
                  </Typography>
                )}
                <Typography sx={{ color: "#b0b8c8", mb: 1.5, fontSize: 13, fontWeight: 500 }}>
                  Opcao 2: URL externa
                </Typography>
                <input
                  type="text"
                  placeholder="https://exemplo.com/imagem.png"
                  value={urlExterna}
                  onChange={(e) => {
                    setUrlExterna(e.target.value);
                    if (e.target.value.trim()) setUploadedUrl(null);
                  }}
                  style={{
                    width: "100%",
                    padding: 10,
                    backgroundColor: "#1e232c",
                    color: "#b0b8c8",
                    border: "1px solid #4a5568",
                    borderRadius: 8,
                    fontSize: 13,
                    outline: "none",
                    marginBottom: 18,
                  }}
                />
                {imagemSelecionada && (
                  <Box sx={{ mt: 2 }}>
                    <Typography sx={{ color: "#b0b8c8", mb: 0.5, fontSize: 13 }}>Preview:</Typography>
                    <Box
                      sx={{
                        display: "flex",
                        justifyContent: "center",
                        bgcolor: "#1a1f27",
                        p: 1.5,
                        borderRadius: 2,
                        border: "1px solid #3a4050",
                      }}
                    >
                      <img
                        src={imagemSelecionada}
                        alt="Preview"
                        style={{ maxWidth: "100%", maxHeight: 200, objectFit: "contain", borderRadius: 4 }}
                      />
                    </Box>
                  </Box>
                )}
                <Box sx={{ mt: 2 }}>
                  <label style={{ color: "#b0b8c8", display: "block", marginBottom: 6, fontSize: 13, fontWeight: 500 }}>
                    Nome do Token:
                  </label>
                  <input
                    type="text"
                    value={nomeNovoToken}
                    onChange={(e) => setNomeNovoToken(e.target.value)}
                    placeholder="Ex: Mapa, Objeto, NPC"
                    style={{
                      width: "100%",
                      padding: 10,
                      backgroundColor: "#1e232c",
                      color: "#e6e9f0",
                      border: "1px solid #4a5568",
                      borderRadius: 8,
                      fontSize: 13,
                      outline: "none",
                    }}
                  />
                </Box>
              </Box>
              <Button
                onClick={salvarNovoToken}
                disabled={!imagemSelecionada || !nomeNovoToken.trim() || uploadLoading}
                variant="contained"
                fullWidth
                sx={{
                  mt: 2,
                  bgcolor: "#5b8cff",
                  borderRadius: 2,
                  py: 1.2,
                  textTransform: "none",
                  fontWeight: 600,
                  fontSize: 14,
                  "&:hover": { bgcolor: "#4a7ae0" },
                  "&.Mui-disabled": { bgcolor: "#2a3440", color: "#6a7480" },
                }}
              >
                Salvar na Biblioteca
              </Button>
            </Box>
          )}
        </Box>
      </Box>
    );
  };

  return (
    <>
      {renderRootPanel()}
      {renderFolderPanel()}
      {renderMenu()}
    </>
  );
}
