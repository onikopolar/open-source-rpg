import React, { useState, useRef, useEffect } from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import Tabs from '@mui/material/Tabs';
import Tab from '@mui/material/Tab';
import FolderIcon from '@mui/icons-material/Folder';
import FolderOpenIcon from '@mui/icons-material/FolderOpen';
import { PastaVisual, TokenVisual, MenuContextualPasta } from "./PastaComponents";
import { DragDropSystem } from "./TokenModal";

// Tipos temporários
type BibliotecaItem = any;
type MenuContextualState = {
  aberto: boolean;
  x: number;
  y: number;
  idPasta?: string | null;
  nomePasta?: string | null;
  idToken?: string | null;
  nomeToken?: string | null;
};

interface TokenDesignProps {
  isOpen: boolean;
  onClose: () => void;
  modalRef: React.RefObject<HTMLDivElement | null>;
  pastaModalRef: React.RefObject<HTMLDivElement | null>;
  activeTab: number;
  setActiveTab: React.Dispatch<React.SetStateAction<number>>;
  imagemSelecionada: string | null;
  setImagemSelecionada: React.Dispatch<React.SetStateAction<string | null>>;
  setImagemBase64: React.Dispatch<React.SetStateAction<string | null>>;
  nomeToken: string;
  setNomeToken: React.Dispatch<React.SetStateAction<string>>;
  bibliotecaTokens: BibliotecaItem[];
  setBibliotecaTokens: React.Dispatch<React.SetStateAction<BibliotecaItem[]>>;
  modalPastaAberto: boolean;
  setModalPastaAberto: React.Dispatch<React.SetStateAction<boolean>>;
  pastaAtual: any;
  setPastaAtual: React.Dispatch<React.SetStateAction<any>>;
  menuContextual: MenuContextualState;
  setMenuContextual: React.Dispatch<React.SetStateAction<MenuContextualState>>;
  menuContextualPasta: MenuContextualState;
  setMenuContextualPasta: React.Dispatch<React.SetStateAction<MenuContextualState>>;
  pastaRenomeando: string | null;
  setPastaRenomeando: React.Dispatch<React.SetStateAction<string | null>>;
  novoNomePasta: string;
  setNovoNomePasta: React.Dispatch<React.SetStateAction<string>>;
  tokenRenomeando: string | null;
  setTokenRenomeando: React.Dispatch<React.SetStateAction<string | null>>;
  novoNomeToken: string;
  setNovoNomeToken: React.Dispatch<React.SetStateAction<string>>;
  criandoSubPasta: boolean;
  setCriandoSubPasta: React.Dispatch<React.SetStateAction<boolean>>;
  salvarTokenNaBiblioteca: () => void;
  criarPasta: (itens: any[], nome?: string) => any;
  adicionarItemNaPasta: (idPasta: string, item: any) => void;
  removerItemDaPasta: (idPasta: string, idItem: string) => void;
  excluirPasta: (idPasta: string) => void;
  renomearPasta: (id: string, novoNome: string) => void;
  buscarItensPorPastaPai: (idPastaPai: string | null) => BibliotecaItem[];
  iniciarRenomeacaoPasta: (id: string, nomeAtual: string) => void;
  salvarRenomeacaoPasta: () => void;
  cancelarRenomeacaoPasta: () => void;
  iniciarRenomeacaoToken: (id: string, nomeAtual: string) => void;
  salvarRenomeacaoToken: () => void;
  cancelarRenomeacaoToken: () => void;
  excluirToken: (idToken: string) => void;
  adicionarItemNaPastaAtual: (idPasta: string, item: any) => void;
  removerItemDaPastaAtual: (idPasta: string, idItem: string) => void;
  abrirSubPasta: (subPasta: any) => void;
  renomearPastaAtual: () => void;
  excluirPastaAtual: () => void;
  criarSubPastaAqui: () => void;
  voltarPasta: () => void;
  recortarToken: (idToken: string, pastaPai: string | null) => void;
  colarToken: (pastaDestinoId: string | null) => void;
  tokenClipboard: { id: string; nome: string; pastaPai: string | null } | null;
  historicoPastas: any[];
  loading: boolean;
}

function TokenDesign({
  isOpen,
  onClose,
  modalRef,
  pastaModalRef,
  activeTab,
  setActiveTab,
  imagemSelecionada,
  setImagemSelecionada,
  setImagemBase64,
  nomeToken,
  setNomeToken,
  bibliotecaTokens,
  setBibliotecaTokens,
  modalPastaAberto,
  setModalPastaAberto,
  pastaAtual,
  setPastaAtual,
  menuContextual,
  setMenuContextual,
  menuContextualPasta,
  setMenuContextualPasta,
  pastaRenomeando,
  setPastaRenomeando,
  novoNomePasta,
  setNovoNomePasta,
  tokenRenomeando,
  setTokenRenomeando,
  novoNomeToken,
  setNovoNomeToken,
  criandoSubPasta,
  setCriandoSubPasta,
  salvarTokenNaBiblioteca,
  criarPasta,
  adicionarItemNaPasta,
  removerItemDaPasta,
  excluirPasta,
  renomearPasta,
  buscarItensPorPastaPai,
  iniciarRenomeacaoPasta,
  salvarRenomeacaoPasta,
  cancelarRenomeacaoPasta,
  iniciarRenomeacaoToken,
  salvarRenomeacaoToken,
  cancelarRenomeacaoToken,
  excluirToken,
  adicionarItemNaPastaAtual,
  removerItemDaPastaAtual,
  abrirSubPasta,
  renomearPastaAtual,
  excluirPastaAtual,
  criarSubPastaAqui,
  voltarPasta,
  recortarToken,
  colarToken,
  tokenClipboard,
  historicoPastas,
  loading,
}: TokenDesignProps) {
  const [dragOverItem, setDragOverItem] = useState<string | null>(null);
  const [menuContextualToken, setMenuContextualToken] = useState<MenuContextualState>({
    aberto: false, x: 0, y: 0, idToken: null, nomeToken: null
  });
  const [urlExterna, setUrlExterna] = useState("");
  const [uploadLoading, setUploadLoading] = useState(false);

  // Isola o sidebar do tabletop: bloqueia mouse/touch/wheel + conecta drag-drop
  useEffect(() => {
    const el = modalRef?.current;
    if (!el) return;
    DragDropSystem.isolateElement(el);
    return () => {
      DragDropSystem.releaseElement(el);
    };
  }, [isOpen, modalRef]);

  // Isola o sub-pasta panel quando aberto
  useEffect(() => {
    const el = pastaModalRef?.current;
    if (!el || !modalPastaAberto) return;
    DragDropSystem.isolateElement(el);
    return () => DragDropSystem.releaseElement(el);
  }, [modalPastaAberto, pastaModalRef]);

  // Registra zona de drop da biblioteca
  useEffect(() => {
    if (!isOpen) return;
    const raf = requestAnimationFrame(() => {
      if (!modalRef?.current) return;
      DragDropSystem.registerZone('BibliotecaRaiz', modalRef.current, {
        onJsonDrop: (dados: any) => {
          console.log('[DEBUG] onJsonDrop raiz recebeu:', dados);
          if (!dados.id) return;
          setBibliotecaTokens((prev: any[]) => {
            // Remove o item de qualquer lugar (raiz ou pastas) e depois adiciona à raiz
            const semItem = prev
              .filter((item: any) => !(item.id === dados.id && item.tipo !== 'pasta'))
              .map((item: any) =>
                item.tipo === 'pasta'
                  ? { ...item, itens: (item.itens || []).filter((i: any) => i.id !== dados.id) }
                  : item
              );
            const jaExisteNaRaiz = semItem.some((item: any) => item.id === dados.id && item.tipo !== 'pasta');
            if (jaExisteNaRaiz) return semItem;
            return [...semItem, { ...dados, pastaPai: null }];
          });
          if (pastaAtual?.itens?.some((i: any) => i.id === dados.id)) {
            setPastaAtual((prev: any) => ({ ...prev, itens: prev.itens.filter((i: any) => i.id !== dados.id) }));
          }
        }
      });
    });
    return () => {
      cancelAnimationFrame(raf);
      DragDropSystem.unregisterZone('BibliotecaRaiz');
    };
  }, [isOpen, modalRef, pastaAtual, setBibliotecaTokens, setPastaAtual]);

  useEffect(() => {
    if (!isOpen) {
      setPastaRenomeando(null);
      setNovoNomePasta('');
      setTokenRenomeando(null);
      setNovoNomeToken('');
      setUrlExterna('');
      setMenuContextual({ aberto: false, x: 0, y: 0, idPasta: null, nomePasta: null });
      setMenuContextualToken({ aberto: false, x: 0, y: 0, idToken: null, nomeToken: null });
      setModalPastaAberto(false);
      setPastaAtual(null);
    }
  }, [isOpen, setPastaRenomeando, setNovoNomePasta, setTokenRenomeando, setNovoNomeToken, setMenuContextual, setModalPastaAberto, setPastaAtual]);

  const handleModalClick = (e: React.MouseEvent) => e.stopPropagation();

  const fecharMenusContextuais = () => {
    if (menuContextual?.aberto) setMenuContextual((prev: MenuContextualState) => ({ ...prev, aberto: false }));
    if (menuContextualPasta?.aberto) setMenuContextualPasta((prev: MenuContextualState) => ({ ...prev, aberto: false }));
    if (menuContextualToken?.aberto) setMenuContextualToken((prev: MenuContextualState) => ({ ...prev, aberto: false }));
  };

  const handleDragStart = (e: React.DragEvent, dados: any) => {
    if (dados.tipo === "token") {
      dados.parentId = dados.id;
    }
    e.dataTransfer.setData('application/json', JSON.stringify(dados));
    e.dataTransfer.effectAllowed = 'move';

    if (dados.tipo === "token" && dados.imagemUrl) {
      const img = new Image();
      img.src = dados.imagemUrl;
      img.onload = () => {
        const size = Math.min(60, dados.larguraOriginal || 60);
        e.dataTransfer.setDragImage(img, size / 2, size / 2);
      };
    }
  };

  const handleCriarSubPasta = (tokenArrastado: any, tokenDestino: any, pastaPaiId: string | null) => {
    console.log('[DEBUG] handleCriarSubPasta:', tokenArrastado, tokenDestino, pastaPaiId);
    const novaSubPasta = {
      id: `pasta-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      tipo: "pasta",
      nome: "Nova subpasta",
      pastaPai: pastaPaiId,
      itens: [tokenArrastado, tokenDestino],
      dataCriacao: new Date().toISOString()
    };
    if (pastaPaiId) {
      setBibliotecaTokens((prev: any[]) => [...prev, novaSubPasta]);
      adicionarItemNaPastaAtual(pastaPaiId, novaSubPasta);
    } else {
      setBibliotecaTokens((prev: any[]) => {
        const filtrado = prev.filter((t: any) => t.id !== tokenArrastado.id && t.id !== tokenDestino.id);
        return [...filtrado, novaSubPasta];
      });
    }
    setCriandoSubPasta(false);
  };

  const fazerDropTokenSobreToken = (e: React.DragEvent, tokenDestino: any, pastaPaiId: string | null) => {
    console.log('[DEBUG] fazerDropTokenSobreToken:', tokenDestino, pastaPaiId);
    e.preventDefault();
    setDragOverItem(null);
    if (criandoSubPasta) return;
    try {
      const dados = JSON.parse(e.dataTransfer.getData('application/json'));
      if (dados.tipo === "token" && dados.id !== tokenDestino.id) {
        setCriandoSubPasta(true);
        if (pastaPaiId) {
          removerItemDaPastaAtual(pastaPaiId, dados.id);
          removerItemDaPastaAtual(pastaPaiId, tokenDestino.id);
        }
        setTimeout(() => handleCriarSubPasta(dados, tokenDestino, pastaPaiId), 50);
      }
    } catch (erro) {
      setCriandoSubPasta(false);
    }
  };

  const fazerDropSobrePasta = (e: React.DragEvent, pastaDestino: any, pastaPaiId: string | null) => {
    console.log('[DEBUG] fazerDropSobrePasta:', pastaDestino, pastaPaiId);
    e.preventDefault();
    try {
      const dados = JSON.parse(e.dataTransfer.getData('application/json'));
      if (dados.id) {
        if (pastaPaiId) removerItemDaPastaAtual(pastaPaiId, dados.id);
        adicionarItemNaPastaAtual(pastaDestino.id, dados);
      }
    } catch (erro) { /* ignore */ }
  };

  const tokenVisualProps = (item: any, pastaPaiId: string | null) => ({
    key: item.id,
    token: item,
    opacity: tokenClipboard?.id === item.id ? 0.35 : undefined,
    estaRenomeando: tokenRenomeando === item.id,
    novoNome: novoNomeToken,
    onNomeChange: setNovoNomeToken,
    onSalvarRenomeacao: salvarRenomeacaoToken,
    onCancelarRenomeacao: cancelarRenomeacaoToken,
    onContextMenu: (dados: any) => setMenuContextualToken({ aberto: true, x: dados.x, y: dados.y, idToken: dados.idToken, nomeToken: dados.nomeToken }),
    onDragStart: (e: React.DragEvent, token: any) => handleDragStart(e, { ...token, tipo: "token", larguraOriginal: token.larguraOriginal, alturaOriginal: token.alturaOriginal }),
    onDragOver: (e: React.DragEvent) => { e.preventDefault(); setDragOverItem(item.id); },
    onDragLeave: () => setDragOverItem(null),
    onDrop: (e: React.DragEvent, tokenDestino: any) => fazerDropTokenSobreToken(e, tokenDestino, pastaPaiId),
  });

  const pastaVisualProps = (item: any, pastaPaiId: string | null) => ({
    key: item.id,
    pasta: item,
    estaRenomeando: pastaRenomeando === item.id,
    novoNome: novoNomePasta,
    onNomeChange: setNovoNomePasta,
    onSalvarRenomeacao: salvarRenomeacaoPasta,
    onCancelarRenomeacao: cancelarRenomeacaoPasta,
    onAbrirPasta: abrirSubPasta,
    onContextMenu: (dados: any) => setMenuContextualPasta({ aberto: true, x: dados.x, y: dados.y, idPasta: dados.idPasta }),
    onDragStart: (e: React.DragEvent, pasta: any) => handleDragStart(e, { ...pasta, tipo: "pasta" }),
    onDragOver: (e: React.DragEvent) => e.preventDefault(),
    onDrop: (e: React.DragEvent, pastaDestino: any) => fazerDropSobrePasta(e, pastaDestino, pastaPaiId),
  });

  const GRID_SX = {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(90px, 1fr))',
    gap: 1.5,
    p: 1,
  };

  const PANEL_SX = {
    position: 'absolute',
    top: 12,
    left: 68,
    bottom: 12,
    width: 270,
    bgcolor: '#1a1f27',
    boxShadow: '4px 8px 32px rgba(0,0,0,0.55)',
    borderRadius: 3,
    border: '1px solid #3a4050',
    overflow: 'hidden',
    display: 'flex',
    flexDirection: 'column',
  };

  const HEADER_SX = {
    background: 'linear-gradient(135deg, #2a313c 0%, #1f252e 100%)',
    borderBottom: '1px solid #3f4b5a',
    px: 2,
    py: 1.5,
    display: 'flex',
    alignItems: 'center',
    gap: 1,
  };

  const CONTENT_SX = {
    flex: 1,
    overflowY: 'auto',
    p: 1.5,
    bgcolor: '#1e232c',
  };

  const SCROLLBAR_SX = {
    '&::-webkit-scrollbar': { width: '6px' },
    '&::-webkit-scrollbar-track': { background: '#2a313c', borderRadius: '10px' },
    '&::-webkit-scrollbar-thumb': { background: '#4a5568', borderRadius: '10px', '&:hover': { background: '#5b8cff' } },
  };

  function EmptyState({ icon: Icon, title, subtitle, small }: { icon: React.ElementType; title: string; subtitle?: string; small?: boolean }) {
    return (
      <Box sx={{ textAlign: 'center', py: small ? 4 : 6, px: 3, color: '#7e8a9a' }}>
        <Icon sx={{ fontSize: small ? 48 : 64, color: '#4a5568', mb: small ? 1 : 2 }} />
        <Typography variant={small ? 'body2' : 'body1'} sx={{ color: '#e6e9f0', fontWeight: 500, mb: 0.5 }}>{title}</Typography>
        {subtitle && <Typography variant="caption">{subtitle}</Typography>}
      </Box>
    );
  }

  const fazerUploadArquivo = async (arquivo: File) => {
    setUploadLoading(true);

    const base64Promise = new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(arquivo);
    });

    const formData = new FormData();
    formData.append('file', arquivo);

    try {
      const [base64Data, response] = await Promise.all([
        base64Promise,
        fetch('/api/upload/token', { method: 'POST', body: formData })
      ]);

      const data = await response.json();

      if (response.ok) {
        setImagemSelecionada(data.url);
        if (base64Data && setImagemBase64) {
          setImagemBase64(base64Data);
        }
      }
    } catch (error) {
      // Silently ignore
    } finally {
      setUploadLoading(false);
    }
  };

  const renderModalPasta = () => {
    if (!pastaAtual || !isOpen) return null;

    const itensDaPasta = pastaAtual.itens || [];
    const subPastas = bibliotecaTokens.filter((item: any) =>
      item.tipo === "pasta" && item.pastaPai === pastaAtual.id
    );
    const tokens = itensDaPasta.filter((item: any) => item.tipo !== "pasta");
    const itensOrdenados = [...subPastas, ...tokens];

    return (
      <Box
        ref={pastaModalRef}
        onMouseDown={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
        onWheel={(e) => e.stopPropagation()}
        sx={{ ...PANEL_SX, zIndex: 101 }}
      >
        <Box sx={HEADER_SX}>
          <Button onClick={voltarPasta} variant="text" sx={{ minWidth: 'auto', color: '#a0a8b8', fontSize: 18, p: 0.5, '&:hover': { color: '#fff' } }}>
            {'<'}
          </Button>
          <FolderIcon sx={{ color: '#5b8cff', fontSize: 20 }} />
          <Typography variant="subtitle1" noWrap sx={{ color: '#e6e9f0', fontWeight: 600, flex: 1 }}>
            {pastaAtual.nome}
          </Typography>
        </Box>

        <Box sx={CONTENT_SX}
          onClick={fecharMenusContextuais}
          onContextMenu={(e) => {
            if (!tokenClipboard) return;
            e.preventDefault();
            setMenuContextualToken({ aberto: true, x: e.clientX, y: e.clientY, idToken: null, nomeToken: null });
          }}
        >
          {itensOrdenados.length === 0 ? (
            <EmptyState icon={FolderOpenIcon} title="Pasta vazia" subtitle="Arraste tokens para ca" small />
          ) : (
            <>
              <Typography sx={{ color: '#b0b8c8', fontSize: 12, mb: 1.5, ml: 0.5 }}>
                {itensOrdenados.length} ite{itensOrdenados.length !== 1 ? 'ns' : 'm'}
              </Typography>
              <Box sx={GRID_SX}>
                {itensOrdenados.map((item: any) => (
                  item.tipo === "pasta" ? (
                    <PastaVisual {...pastaVisualProps(item, pastaAtual.id)} />
                  ) : (
                    <TokenVisual {...tokenVisualProps(item, pastaAtual.id)} />
                  )
                ))}
              </Box>
            </>
          )}
        </Box>

        {menuContextualPasta?.aberto && (
          <MenuContextualPasta
            x={menuContextualPasta.x} y={menuContextualPasta.y}
            onRenomear={() => {
              const subPasta = bibliotecaTokens.find((p: any) => p.id === menuContextualPasta.idPasta);
              if (subPasta) iniciarRenomeacaoPasta(subPasta.id, subPasta.nome);
              setMenuContextualPasta({ aberto: false, x: 0, y: 0, idPasta: null });
            }}
            onExcluir={() => { excluirPasta(menuContextualPasta.idPasta!); setMenuContextualPasta({ aberto: false, x: 0, y: 0, idPasta: null }); }}
            onFechar={() => setMenuContextualPasta({ aberto: false, x: 0, y: 0, idPasta: null })}
          />
        )}
      </Box>
    );
  };

  const renderConteudoAba = () => {
    switch (activeTab) {
      case 0: {
        const itensRaiz = buscarItensPorPastaPai(null);

        // 🛡️ FILTRO ANTI-DUPLICAÇÃO
        const itensUnicos = Array.from(
          new Map(itensRaiz.map(item => [item.id, item])).values()
        );

        const pastas = itensUnicos.filter((item: any) => item.tipo === "pasta");
        const tokens = itensUnicos.filter((item: any) => item.tipo === "token");
        const itensOrdenados = [...pastas, ...tokens];

        if (itensRaiz.length === 0) {
          return (
            <Box sx={{ color: '#a0a8b8', textAlign: 'center', py: 3, px: 2, backgroundColor: '#252b35', borderRadius: 3, border: '1px dashed #4a5568' }}>
              <EmptyState icon={FolderOpenIcon} title="Nenhum token na biblioteca" subtitle='Importe um token na aba "Importar"' />
            </Box>
          );
        }

        return (
          <Box>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2, px: 1 }}>
              <Typography sx={{ color: '#b0b8c8', fontWeight: 600, fontSize: 14, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                Biblioteca • {itensRaiz.length} ite{itensRaiz.length !== 1 ? 'ns' : 'm'}
              </Typography>
              <Typography sx={{ color: '#5b8cff', fontSize: 13 }}>
                Arraste para organizar
              </Typography>
            </Box>

            <Box sx={GRID_SX}>
              {itensOrdenados.map((item: any, index: number) => {
                const key = `${item.tipo}-${item.id}-${index}`;
                if (item.tipo === "pasta") {
                  return (
                    <Box key={key} sx={{ transform: 'scale(1)', transition: 'transform 0.2s', width: '100%', height: '100%' }}>
                      <PastaVisual
                        {...pastaVisualProps(item, null)}
                        onAbrirPasta={(pasta: any) => { setPastaAtual(pasta); setModalPastaAberto(true); }}
                        onContextMenu={(dados: any) => setMenuContextual({ aberto: true, x: dados.x, y: dados.y, idPasta: dados.idPasta, nomePasta: dados.nomePasta })}
                        onDragOver={(e: React.DragEvent, pasta: any) => { e.preventDefault(); setDragOverItem(pasta.id); }}
                        onDrop={(e: React.DragEvent, pastaDestino: any) => {
                          e.preventDefault();
                          setDragOverItem(null);
                          try {
                            const dados = JSON.parse(e.dataTransfer.getData('application/json'));
                            if (dados.tipo === "token" && dados.id) {
                              const tokenParaMover = bibliotecaTokens.find((t: any) => t.id === dados.id);
                              if (tokenParaMover) {
                                setBibliotecaTokens((prev: any[]) => prev.filter((item: any) => item.id !== dados.id));
                                adicionarItemNaPastaAtual(pastaDestino.id, tokenParaMover);
                              }
                            }
                          } catch (erro) { /* ignore */ }
                        }}
                      />
                    </Box>
                  );
                }
                return (
                  <TokenVisual
                    {...tokenVisualProps(item, null)}
                    onDrop={(e: React.DragEvent, tokenDestino: any) => {
                      e.preventDefault();
                      setDragOverItem(null);
                      try {
                        const dados = JSON.parse(e.dataTransfer.getData('application/json'));
                        if (dados.tipo === "token" && dados.id !== tokenDestino.id) {
                          setCriandoSubPasta(true);
                          setTimeout(() => handleCriarSubPasta(dados, tokenDestino, null), 50);
                        }
                      } catch (erro) { setCriandoSubPasta(false); }
                    }}
                  />
                );
              })}
            </Box>
          </Box>
        );
      }

      case 1:
        return (
          <Box sx={{ p: 1.5 }}>
            <Typography sx={{ color: '#e6e9f0', mb: 1.5, fontWeight: 600, fontSize: 14 }}>
              Importar Nova Imagem
            </Typography>

            <Box sx={{ backgroundColor: '#252b35', borderRadius: 3, p: 2, border: '1px solid #3a4050' }}>
              <Typography sx={{ color: '#b0b8c8', mb: 1.5, fontSize: 13, fontWeight: 500 }}>
                Opcao 1: Upload de arquivo
              </Typography>

              <input
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const arquivo = e.target.files?.[0];
                  if (arquivo) {
                    fazerUploadArquivo(arquivo);
                  }
                }}
                style={{
                  width: '100%',
                  padding: 10,
                  backgroundColor: '#1e232c',
                  color: '#b0b8c8',
                  border: '2px dashed #4a5568',
                  borderRadius: 8,
                  cursor: 'pointer',
                  fontSize: 13,
                  marginBottom: 18
                }}
                disabled={uploadLoading}
              />

              {uploadLoading && (
                <Typography sx={{ color: '#5b8cff', textAlign: 'center', my: 2 }}>
                  Enviando imagem...
                </Typography>
              )}

              <Typography sx={{ color: '#b0b8c8', mb: 1.5, fontSize: 13, fontWeight: 500 }}>
                Opcao 2: URL externa
              </Typography>

              <input
                type="text"
                placeholder="https://exemplo.com/imagem.png"
                value={urlExterna}
                onChange={(e) => {
                  const novaUrl = e.target.value;
                  setUrlExterna(novaUrl);
                  if (novaUrl.trim()) {
                    setImagemSelecionada(novaUrl.trim());
                  } else {
                    setImagemSelecionada(null);
                  }
                }}
                style={{
                  width: '100%',
                  padding: 10,
                  backgroundColor: '#1e232c',
                  color: '#b0b8c8',
                  border: '1px solid #4a5568',
                  borderRadius: 8,
                  fontSize: 13,
                  outline: 'none',
                  transition: 'border-color 0.2s',
                  marginBottom: 18
                }}
                onFocus={(e) => e.target.style.borderColor = '#5b8cff'}
                onBlur={(e) => e.target.style.borderColor = '#4a5568'}
              />

              {imagemSelecionada && (
                <Box sx={{ mt: 2 }}>
                  <Typography sx={{ color: '#b0b8c8', mb: 0.5, fontSize: 13 }}>Preview:</Typography>
                  <Typography sx={{ color: '#7e8a9a', fontSize: 12, mb: 1, wordBreak: 'break-all', overflowWrap: 'break-word' }}>
                    URL: {imagemSelecionada.substring(0, 100)}...
                  </Typography>
                  <Box sx={{ display: 'flex', justifyContent: 'center', bgcolor: '#1a1f27', p: 1.5, borderRadius: 2, border: '1px solid #3a4050' }}>
                    <img
                      src={imagemSelecionada}
                      alt="Preview"
                      style={{ maxWidth: '100%', maxHeight: 200, objectFit: 'contain', borderRadius: 4 }}
                      onError={(e) => {
                        e.currentTarget.src = '';
                        e.currentTarget.alt = 'Erro ao carregar imagem';
                      }}
                    />
                  </Box>
                </Box>
              )}

              <Box sx={{ mt: 2 }}>
                <label htmlFor="nomeToken" style={{ color: '#b0b8c8', display: 'block', marginBottom: 6, fontSize: 13, fontWeight: 500 }}>
                  Nome do Token:
                </label>
                <input
                  type="text"
                  id="nomeToken"
                  value={nomeToken}
                  onChange={(e) => setNomeToken(e.target.value)}
                  placeholder="Ex: Mapa, Objeto, NPC, Inimigo, Carlos"
                  style={{
                    width: '100%',
                    padding: 10,
                    backgroundColor: '#1e232c',
                    color: '#e6e9f0',
                    border: '1px solid #4a5568',
                    borderRadius: 8,
                    fontSize: 13,
                    outline: 'none',
                    transition: 'border-color 0.2s'
                  }}
                  onFocus={(e) => e.target.style.borderColor = '#5b8cff'}
                  onBlur={(e) => e.target.style.borderColor = '#4a5568'}
                />
                {nomeToken && (
                  <p style={{ color: '#7e8a9a', marginTop: 8, fontSize: 13 }}>
                    Token será salvo como: <strong style={{ color: '#5b8cff' }}>{nomeToken}</strong>
                  </p>
                )}
              </Box>
            </Box>

            <Button
              onClick={() => salvarTokenNaBiblioteca()}
              disabled={!imagemSelecionada || !nomeToken?.trim() || uploadLoading}
              variant="contained"
              fullWidth
              sx={{
                mt: 2,
                bgcolor: '#5b8cff',
                borderRadius: 2,
                py: 1.2,
                textTransform: 'none',
                fontWeight: 600,
                fontSize: 14,
                boxShadow: '0 4px 12px rgba(91,140,255,0.3)',
                '&:hover': { bgcolor: '#4a7ae0', boxShadow: '0 6px 16px rgba(91,140,255,0.4)' },
                '&.Mui-disabled': { bgcolor: '#2a3440', color: '#6a7480' }
              }}
            >
              Salvar na Biblioteca
            </Button>
          </Box>
        );

      default:
        return <Box sx={{ color: '#fff', textAlign: 'center', py: 3 }}>Selecione uma aba</Box>;
    }
  };

  return (
    <>
      <Box
        ref={modalRef}
        onClick={handleModalClick}
        onMouseDown={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
        onWheel={(e) => e.stopPropagation()}
        sx={{
          ...PANEL_SX,
          pointerEvents: isOpen ? 'auto' : 'none',
          zIndex: 100,
          // ...
          transform: isOpen ? 'translateX(0)' : 'translateX(calc(-100% - 20px))',
          opacity: isOpen ? 1 : 0,
          transition: 'transform 0.25s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.2s ease',
        }}
      >
        <Box sx={HEADER_SX}>
          <FolderIcon sx={{ color: '#5b8cff' }} />
          <Typography variant="subtitle1" sx={{ color: '#e6e9f0', fontWeight: 600, letterSpacing: '0.5px' }}>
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
            bgcolor: '#1e232c',
            '& .MuiTab-root': {
              color: '#a0a8b8',
              fontWeight: 600,
              textTransform: 'none',
              fontSize: 13,
              minHeight: 36,
              minWidth: 'auto',
              px: 2,
              '&.Mui-selected': { color: '#5b8cff', fontWeight: 700 }
            },
            '& .MuiTabs-indicator': { bgcolor: '#5b8cff', height: 2, borderRadius: '2px 2px 0 0' }
          }}
        >
          <Tab label="Biblioteca" />
          <Tab label="Importar" />
        </Tabs>

        <Box
          sx={{ ...CONTENT_SX, ...SCROLLBAR_SX }}
          onClick={fecharMenusContextuais}
          onContextMenu={(e) => {
            if (!tokenClipboard) return;
            e.preventDefault();
            setMenuContextualToken({
              aberto: true,
              x: e.clientX,
              y: e.clientY,
              idToken: null,
              nomeToken: null,
            });
          }}
        >
          {renderConteudoAba()}
        </Box>

        {menuContextual?.aberto && (
          <MenuContextualPasta
            x={menuContextual.x}
            y={menuContextual.y}
            onRenomear={() => {
              if (menuContextual.idPasta && menuContextual.nomePasta) {
                iniciarRenomeacaoPasta(menuContextual.idPasta, menuContextual.nomePasta);
              }
              setMenuContextual({ aberto: false, x: 0, y: 0, idPasta: null, nomePasta: null });
            }}
            onExcluir={() => {
              if (menuContextual.idPasta) excluirPasta(menuContextual.idPasta);
              setMenuContextual({ aberto: false, x: 0, y: 0, idPasta: null, nomePasta: null });
            }}
            onFechar={() => setMenuContextual({ aberto: false, x: 0, y: 0, idPasta: null, nomePasta: null })}
          />
        )}

        {menuContextualToken?.aberto && (
          <MenuContextualPasta
            x={menuContextualToken.x}
            y={menuContextualToken.y}
            onRenomear={menuContextualToken.idToken ? () => {
              iniciarRenomeacaoToken(menuContextualToken.idToken!, menuContextualToken.nomeToken || '');
              setMenuContextualToken({ aberto: false, x: 0, y: 0, idToken: null, nomeToken: null });
            } : undefined}
            onRecortar={menuContextualToken.idToken && !tokenClipboard ? () => {
              recortarToken(menuContextualToken.idToken!, pastaAtual?.id || null);
            } : undefined}
            onColar={tokenClipboard ? () => {
              colarToken(pastaAtual?.id || null);
              setMenuContextualToken({ aberto: false, x: 0, y: 0, idToken: null, nomeToken: null });
            } : undefined}
            onExcluir={menuContextualToken.idToken ? () => {
              excluirToken(menuContextualToken.idToken!);
              setMenuContextualToken({ aberto: false, x: 0, y: 0, idToken: null, nomeToken: null });
            } : undefined}
            onFechar={() => setMenuContextualToken({ aberto: false, x: 0, y: 0, idToken: null, nomeToken: null })}
          />
        )}
      </Box>

      {renderModalPasta()}
    </>
  );
}

export default TokenDesign;