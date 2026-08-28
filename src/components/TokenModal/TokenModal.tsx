import React, { useState, useEffect, useRef } from "react";
import TokenDesign from "./TokenDesign";
import DragDropSystem from "../../utils/DragDropSystem";

// Tipos temporários
type BibliotecaItem = any; // item pode ser token ou pasta
type TokenClipboard = { id: string; nome: string; pastaPai: string | null } | null;

interface TokenModalProps {
  open?: boolean;
  onClose?: () => void;
}

function renomearPastaUtil(
  idPasta: string,
  novoNome: string,
  setBibliotecaTokens: React.Dispatch<React.SetStateAction<BibliotecaItem[]>>,
  setPastaAtual?: React.Dispatch<React.SetStateAction<any>>
) {
  setBibliotecaTokens((prev: any[]) => {
    const novos = prev.map((item: any) =>
      item.id === idPasta && item.tipo === "pasta"
        ? { ...item, nome: novoNome }
        : item
    );
    return novos;
  });

  if (setPastaAtual) {
    setPastaAtual((prev: any) => {
      if (prev?.id === idPasta) {
        return { ...prev, nome: novoNome };
      }
      return prev;
    });
  }
}

async function renomearTokenUtil(
  idToken: string,
  novoNome: string,
  setBibliotecaTokens: React.Dispatch<React.SetStateAction<BibliotecaItem[]>>
) {
  console.log('[renomearTokenUtil] INÍCIO - idToken:', idToken, 'novoNome:', novoNome);

  setBibliotecaTokens((prev: any[]) => {
    const token = prev.find((item: any) => item.id === idToken && item.tipo === 'token');
    console.log('[renomearTokenUtil] Token encontrado no state?', !!token, 'nome antigo:', token?.nome, 'tipo:', token?.tipo, 'parentId:', token?.parentId);
    const novos = prev.map((item: any) =>
      item.id === idToken && item.tipo === "token"
        ? { ...item, nome: novoNome }
        : item
    );
    return novos;
  });

  try {
    console.log('[renomearTokenUtil] Enviando PUT /api/Tabletop/' + idToken + ' com body:', JSON.stringify({ nome: novoNome }));
    const response = await fetch(`/api/Tabletop/${idToken}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nome: novoNome })
    });
    const data = await response.json();
    console.log('[renomearTokenUtil] Resposta do servidor - status:', response.status, 'body:', JSON.stringify(data));
    if (!response.ok) {
      console.error('[renomearTokenUtil]  Servidor retornou erro:', data);
    } else {
      console.log('[renomearTokenUtil]  Token renomeado no servidor. parentId retornado:', data.parentId);
    }
  } catch (e: any) {
    console.error('[renomearTokenUtil]  Erro de rede:', e.message);
  }
}


function sanitizarPastas(pastas: any[]): any[] {
  return pastas.map((p) => {
    const copia = JSON.parse(JSON.stringify(p));
    const limpar = (obj: any) => {
      if (Array.isArray(obj)) {
        obj.forEach(limpar);
      } else if (obj && typeof obj === 'object') {
        for (const chave of Object.keys(obj)) {
          if (chave.toLowerCase().includes('base64')) {
            delete obj[chave];
          } else {
            limpar(obj[chave]);
          }
        }
      }
    };
    limpar(copia);
    return copia;
  });
}

function TokenModal({ open = false, onClose }: TokenModalProps) {
  const [openState, setOpenState] = useState(open);
  const [isDragging, setIsDragging] = useState(false);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isDragging && open === false) return;
    setOpenState(open);
  }, [open, isDragging]);

  const onCloseHandler = () => {
    setIsDragging(false);
    setOpenState(false);
    onClose?.();
  };

  useEffect(() => {
    const handleDragStartGlobal = () => setIsDragging(true);
    const handleDragEndGlobal = () => {
      setIsDragging(false);
      if (!open) setOpenState(false);
    };

    window.addEventListener('dragstart', handleDragStartGlobal);
    window.addEventListener('dragend', handleDragEndGlobal);
    document.addEventListener('dragstart', handleDragStartGlobal);
    document.addEventListener('dragend', handleDragEndGlobal);

    return () => {
      window.removeEventListener('dragstart', handleDragStartGlobal);
      window.removeEventListener('dragend', handleDragEndGlobal);
      document.removeEventListener('dragstart', handleDragStartGlobal);
      document.removeEventListener('dragend', handleDragEndGlobal);
    };
  }, [open]);

  const [activeTab, setActiveTab] = useState(0);
  const [imagemSelecionada, setImagemSelecionada] = useState<string | null>(null);
  const [imagemBase64, setImagemBase64] = useState<string | null>(null);
  const [nomeToken, setNomeToken] = useState("");
  const [bibliotecaTokens, setBibliotecaTokens] = useState<BibliotecaItem[]>([]);

  const [modalPastaAberto, setModalPastaAberto] = useState(false);
  const [pastaAtual, setPastaAtual] = useState<any>(null);
  const [historicoPastas, setHistoricoPastas] = useState<any[]>([]);
  const pastaModalRef = useRef<HTMLDivElement | null>(null);

  const [menuContextual, setMenuContextual] = useState({
    aberto: false, x: 0, y: 0, idPasta: null, nomePasta: null
  });

  const [menuContextualPasta, setMenuContextualPasta] = useState({
    aberto: false, x: 0, y: 0, idPasta: null
  });

  const [pastaRenomeando, setPastaRenomeando] = useState<string | null>(null);
  const [novoNomePasta, setNovoNomePasta] = useState("");

  const [tokenRenomeando, setTokenRenomeando] = useState<string | null>(null);
  const [novoNomeToken, setNovoNomeToken] = useState("");

  const [criandoSubPasta, setCriandoSubPasta] = useState(false);
  const [menuContextualToken, setMenuContextualToken] = useState({
    aberto: false, x: 0, y: 0, idToken: null, nomeToken: null
  });
  const [tokenClipboard, setTokenClipboard] = useState<TokenClipboard>(null);

  const recortarToken = (idToken: string, pastaPai: string | null) => {
    let token;
    if (pastaPai) {
      const pasta = bibliotecaTokens.find((p: any) => p.id === pastaPai && p.tipo === 'pasta');
      token = pasta?.itens?.find((t: any) => t.id === idToken && t.tipo === 'token');
    } else {
      token = bibliotecaTokens.find((t: any) => t.id === idToken && t.tipo === 'token');
    }
    if (!token) return;
    setTokenClipboard({ id: token.id, nome: token.nome, pastaPai });
    setMenuContextualToken({ aberto: false, x: 0, y: 0, idToken: null, nomeToken: null });
  };

  const colarToken = (pastaDestinoId: string | null) => {
    if (!tokenClipboard) return;

    let token;
    if (tokenClipboard.pastaPai) {
      const pasta = bibliotecaTokens.find((p: any) => p.id === tokenClipboard.pastaPai && p.tipo === 'pasta');
      token = pasta?.itens?.find((t: any) => t.id === tokenClipboard.id && t.tipo === 'token');
    } else {
      token = bibliotecaTokens.find((t: any) => t.id === tokenClipboard.id && t.tipo === 'token');
    }

    if (!token) { setTokenClipboard(null); return; }

    if (tokenClipboard.pastaPai) {
      removerItemDaPastaAtual(tokenClipboard.pastaPai, tokenClipboard.id);
    } else {
      setBibliotecaTokens((prev: any[]) => prev.filter((t: any) => t.id !== tokenClipboard.id));
    }

    const tokenLimpo = { ...token, _recortado: false };
    if (pastaDestinoId) {
      adicionarItemNaPastaAtual(pastaDestinoId, tokenLimpo);
    } else {
      setBibliotecaTokens((prev: any[]) => {
        const jaExiste = prev.some((t: any) => t.id === tokenLimpo.id && t.tipo === 'token');
        if (jaExiste) return prev;
        return [...prev, tokenLimpo];
      });
    }
    setTokenClipboard(null);
  };

  const handleDragStart = (e: React.DragEvent, dados: any) => {
    setIsDragging(true);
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

  const carregarTokensBiblioteca = async () => {
    try {
      setLoading(true);
      const response = await fetch('/api/Tabletop/tokens');
      const data = await response.json();
      console.log('[carregarTokensBiblioteca] Resposta do servidor - total tokens:', data.length);
      data.forEach((t: any) => {
        console.log(`[carregarTokensBiblioteca]   id=${t.id} tokenId=${t.tokenId} nome="${t.nome}" parentId=${t.parentId}`);
      });

      if (response.ok) {
        const seenTokenIds = new Set<string>();
        const tokensServidor = data
          .filter((token: any) => {
            if (seenTokenIds.has(token.tokenId)) {
              console.warn(`[Biblioteca] Token duplicado ignorado: ${token.tokenId} (DB id: ${token.id})`);
              return false;
            }
            seenTokenIds.add(token.tokenId);
            return true;
          })
          .map((token: any) => ({
            id: token.id,
            tokenId: token.tokenId,
            tipo: "token",
            nome: token.nome,
            imagemUrl: token.imageUrl,
            imagemBase64: token.imageBase64 || null,
            larguraOriginal: token.larguraOriginal,
            alturaOriginal: token.alturaOriginal,
            mimeType: token.mimeType || null,
            parentId: token.parentId,
            pastaPai: null,
            dataCriacao: token.createdAt
          }));

        let pastasSalvas: any[] = [];
        try {
          const res = await fetch('/api/Tabletop/folders');
          if (res.ok) pastasSalvas = await res.json();
        } catch (e) { /* ignora */ }

        const todosItens = [...tokensServidor, ...pastasSalvas];
        const seenIds = new Set<string>();
        const deduped = todosItens.filter((item: any) => {
          if (seenIds.has(item.id)) return false;
          seenIds.add(item.id);
          return true;
        });

        setBibliotecaTokens(deduped);
      }
    } catch (error) {
      // Silently ignore fetch errors
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const pastas = bibliotecaTokens.filter((item: any) => item.tipo === 'pasta');
    const seenPastaIds = new Set<string>();
    const pastasDeduped = pastas.filter((p: any) => {
      if (seenPastaIds.has(p.id)) return false;
      seenPastaIds.add(p.id);
      return true;
    });
    if (pastasDeduped.length > 0) {
      fetch('/api/Tabletop/folders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(sanitizarPastas(pastasDeduped)),
      }).catch(() => {});
    }
  }, [bibliotecaTokens]);

  const salvarTokenNaAPI = async (token: any) => {
    try {
      const response = await fetch('/api/Tabletop/tokens', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(token)
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Erro ao salvar token');
      }
      return data;
    } catch (error) {
      return null;
    }
  };

  const deletarTokenDaAPI = async (id: string) => {
    try {
      const response = await fetch(`/api/Tabletop/${id}`, {
        method: 'DELETE'
      });
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Erro ao deletar token');
      }
      return true;
    } catch (error) {
      return false;
    }
  };

  const salvarTokenNaBiblioteca = async () => {
    if (!imagemSelecionada || !nomeToken.trim()) return;

    try {
      setLoading(true);

      const img = new Image();
      img.src = imagemSelecionada;

      await new Promise((resolve) => {
        img.onload = resolve;
        img.onerror = resolve;
      });

      const novoToken = {
        tokenId: `token-${Date.now()}`,
        nome: nomeToken.trim(),
        x: 0,
        y: 0,
        escala: 1,
        larguraOriginal: img.naturalWidth || 50,
        alturaOriginal: img.naturalHeight || 50,
        invertido: false,
        oculto: false,
        bloqueado: false,
        imageUrl: imagemSelecionada,
        imageBase64: imagemBase64 || null,
        mimeType: null
      };

      const tokenSalvo = await salvarTokenNaAPI(novoToken);

      if (tokenSalvo) {
        const tokenParaBiblioteca = {
          id: tokenSalvo.id,
          tokenId: tokenSalvo.tokenId || novoToken.tokenId,
          tipo: "token",
          nome: nomeToken.trim(),
          imagemUrl: imagemSelecionada,
          imagemBase64: imagemBase64 || null,
          larguraOriginal: tokenSalvo.larguraOriginal,
          alturaOriginal: tokenSalvo.alturaOriginal,
          pastaPai: null,
          dataCriacao: new Date().toISOString()
        };

        setBibliotecaTokens((prev: any[]) => {
          const jaExiste = prev.some((t: any) => t.id === tokenParaBiblioteca.id && t.tipo === 'token');
          if (jaExiste) {
            return prev.map((t: any) =>
              t.id === tokenParaBiblioteca.id && t.tipo === 'token'
                ? tokenParaBiblioteca
                : t
            );
          }
          return [...prev, tokenParaBiblioteca];
        });
        setImagemSelecionada(null);
        setImagemBase64(null);
        setNomeToken("");
        setActiveTab(0);
      }
    } catch (error) {
      // Silently ignore save errors
    } finally {
      setLoading(false);
    }
  };

  const excluirToken = async (idToken: string) => {
    const deletado = await deletarTokenDaAPI(idToken);
    if (deletado) {
      setBibliotecaTokens((prev: any[]) => prev.filter((item: any) => item.id !== idToken || item.tipo !== "token"));
    }
  };

  const renomearToken = (id: string, novoNome: string) => {
    renomearTokenUtil(id, novoNome, setBibliotecaTokens);
  };

  const renomearPasta = (id: string, novoNome: string) => {
    renomearPastaUtil(id, novoNome, setBibliotecaTokens, setPastaAtual);
  };

  const _iniciar = (
    setId: React.Dispatch<React.SetStateAction<string | null>>,
    setNome: React.Dispatch<React.SetStateAction<string>>,
    setMenu: React.Dispatch<React.SetStateAction<any>>
  ) => (id: string, nomeAtual: string) => {
    console.log('[_iniciar] Iniciando renomeação - id:', id, 'nomeAtual:', nomeAtual);
    setId(id); setNome(nomeAtual); setMenu((prev: any) => ({ ...prev, aberto: false }));
  };

  const _salvar = (
    idState: string | null,
    nomeState: string,
    setId: React.Dispatch<React.SetStateAction<string | null>>,
    setNome: React.Dispatch<React.SetStateAction<string>>,
    onRename: (id: string, novoNome: string) => void
  ) => () => {
    console.log('[_salvar] Salvando renomeação - idState:', idState, 'nomeState:', nomeState, 'nomeState.trim():', nomeState?.trim());
    if (idState && nomeState?.trim()) {
      console.log('[_salvar]  Vai chamar onRename');
      onRename(idState, nomeState.trim());
    } else {
      console.log('[_salvar]  Condição FALHOU - idState ou nomeState.trim() é falsy. Não vai renomear!');
    }
    setId(null); setNome("");
  };

  const _cancelar = (
    setId: React.Dispatch<React.SetStateAction<string | null>>,
    setNome: React.Dispatch<React.SetStateAction<string>>
  ) => () => { setId(null); setNome(""); };

  const iniciarRenomeacaoPasta = _iniciar(setPastaRenomeando, setNovoNomePasta, setMenuContextual);
  const salvarRenomeacaoPasta = _salvar(pastaRenomeando, novoNomePasta, setPastaRenomeando, setNovoNomePasta, renomearPasta);
  const cancelarRenomeacaoPasta = _cancelar(setPastaRenomeando, setNovoNomePasta);

  const iniciarRenomeacaoToken = _iniciar(setTokenRenomeando, setNovoNomeToken, setMenuContextualToken);
  const salvarRenomeacaoToken = _salvar(tokenRenomeando, novoNomeToken, setTokenRenomeando, setNovoNomeToken, renomearToken);
  const cancelarRenomeacaoToken = _cancelar(setTokenRenomeando, setNovoNomeToken);

  const criarPasta = (itensDentro: any[], nomeSugerido?: string) => {
    const pastasExistentes = bibliotecaTokens.filter((item: any) => item.tipo === "pasta");
    const novaPasta = {
      id: `pasta-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      tipo: "pasta",
      nome: nomeSugerido || `Pasta ${pastasExistentes.length + 1}`,
      pastaPai: null,
      itens: itensDentro || [],
      dataCriacao: new Date().toISOString()
    };
    return novaPasta;
  };

  const atualizarItens = (idPasta: string, operacao: (p: any) => any) => (prev: any[]) =>
    prev.map((p: any) => p.id === idPasta && p.tipo === "pasta" ? operacao(p) : p);

  const adicionarItemNaPasta = (idPasta: string, item: any) => {
    setBibliotecaTokens(atualizarItens(idPasta, (p: any) => {
      const semDuplicata = p.itens.filter((i: any) => i.id !== item.id);
      return { ...p, itens: [...semDuplicata, item] };
    }));
  };

  const removerItemDaPasta = (idPasta: string, idItem: string) => {
    setBibliotecaTokens(atualizarItens(idPasta, (p: any) => ({ ...p, itens: p.itens.filter((i: any) => i.id !== idItem) })));
  };

  const adicionarItemNaPastaAtual = (idPasta: string, item: any) => {
      console.log('[DEBUG] adicionarItemNaPastaAtual:', idPasta, 'item:', item);
    adicionarItemNaPasta(idPasta, item);
    setPastaAtual((prev: any) => {
      if (prev?.id !== idPasta) return prev;
      const jaExiste = prev.itens?.some((i: any) => i.id === item.id);
      if (jaExiste) return prev;
      return { ...prev, itens: [...(prev.itens || []), item] };
    });
  };

  const removerItemDaPastaAtual = (idPasta: string, idItem: string) => {
      console.log('[DEBUG] removerItemDaPastaAtual:', idPasta, 'idItem:', idItem);
    removerItemDaPasta(idPasta, idItem);
    setPastaAtual((prev: any) => prev?.id === idPasta ? { ...prev, itens: prev.itens.filter((i: any) => i.id !== idItem) } : prev);
  };

  const excluirPasta = (idPasta: string) => {
      console.log('[DEBUG] excluirPasta chamada:', idPasta);
    setBibliotecaTokens((prev: any[]) => {
      const pasta = prev.find((item: any) => item.id === idPasta && item.tipo === "pasta");
      if (!pasta) return prev;
      // Ao excluir a pasta, move seus itens para a raiz limpando pastaPai
      const itensMovidos = (pasta.itens || []).map((item: any) => ({
        ...item,
        pastaPai: null
      }));
      return [...prev.filter((item: any) => item.id !== idPasta), ...itensMovidos];
    });
  };

  const buscarItensPorPastaPai = (idPastaPai: string | null) => bibliotecaTokens.filter((item: any) =>
    idPastaPai === null ? !item.pastaPai : item.pastaPai === idPastaPai
  );

  const abrirSubPasta = (subPasta: any) => {
    setHistoricoPastas((prev: any[]) => [...prev, pastaAtual]);
    setModalPastaAberto(false);

    setTimeout(() => {
      setPastaAtual(subPasta);
      setModalPastaAberto(true);
    }, 100);
  };

  const voltarPasta = () => {
    if (historicoPastas.length === 0) {
      setModalPastaAberto(false);
      setPastaAtual(null);
    } else {
      const pastaAnterior = historicoPastas[historicoPastas.length - 1];
      setHistoricoPastas((prev: any[]) => prev.slice(0, -1));
      setModalPastaAberto(false);
      setTimeout(() => {
        setPastaAtual(pastaAnterior);
        setModalPastaAberto(true);
      }, 100);
    }
  };

  const renomearPastaAtual = () => {
    if (pastaAtual) {
      iniciarRenomeacaoPasta(pastaAtual.id, pastaAtual.nome);
    }
  };

  const excluirPastaAtual = () => {
    if (pastaAtual) {
      excluirPasta(pastaAtual.id);
      setModalPastaAberto(false);
      setPastaAtual(null);
    }
  };

  const criarSubPastaAqui = () => {
    if (!pastaAtual) return;

    const novaSubPasta = {
      id: `pasta-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      tipo: "pasta",
      nome: "Nova subpasta",
      pastaPai: pastaAtual.id,
      itens: [],
      dataCriacao: new Date().toISOString()
    };
    setBibliotecaTokens((prev: any[]) => [...prev, novaSubPasta]);
    adicionarItemNaPastaAtual(pastaAtual.id, novaSubPasta);
  };

  useEffect(() => {
    if (openState) {
      carregarTokensBiblioteca();
    }
  }, [openState]);

  useEffect(() => {
    if (modalPastaAberto && pastaAtual && pastaModalRef.current) {
      DragDropSystem.registerZone(`Pasta-${pastaAtual.id}`, pastaModalRef.current, {
        onJsonDrop: (dados: any) => {
          if (dados.tipo !== "token" || !dados.id) return;

          setBibliotecaTokens((prev: any[]) => {
            const limpo = prev
              .filter((item: any) => !(item.id === dados.id && item.tipo === 'token'))
              .map((item: any) =>
                item.tipo === 'pasta'
                  ? { ...item, itens: item.itens.filter((i: any) => i.id !== dados.id) }
                  : item
              );
            return limpo.map((item: any) =>
              item.id === pastaAtual.id && item.tipo === 'pasta'
                ? {
                    ...item,
                    itens: item.itens.some((i: any) => i.id === dados.id)
                      ? item.itens
                      : [...item.itens, dados]
                  }
                : item
            );
          });

          setPastaAtual((prev: any) => {
            if (!prev) return prev;
            const jaExiste = prev.itens?.some((i: any) => i.id === dados.id);
            if (jaExiste) return prev;
            return { ...prev, itens: [...(prev.itens || []), dados] };
          });
        }
      });
    }

    return () => {
      if (pastaAtual) {
        DragDropSystem.unregisterZone(`Pasta-${pastaAtual.id}`);
      }
    };
  }, [modalPastaAberto, pastaAtual]);

  useEffect(() => {
    const handleAbrirPasta = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      setPastaAtual(detail.pasta);
      setModalPastaAberto(true);
      setOpenState(true);
    };

    window.addEventListener("abrirPasta", handleAbrirPasta);
    return () => window.removeEventListener("abrirPasta", handleAbrirPasta);
  }, []);

  useEffect(() => {
    if (!openState) {
      setPastaRenomeando(null);
      setNovoNomePasta('');
      setTokenRenomeando(null);
      setNovoNomeToken('');
      setMenuContextual({
        aberto: false, x: 0, y: 0, idPasta: null, nomePasta: null
      });
      setMenuContextualToken({
        aberto: false, x: 0, y: 0, idToken: null, nomeToken: null
      });
    }
  }, [openState]);

  useEffect(() => {
    if (!openState || bibliotecaTokens.length === 0) return;

    const seenIds = new Set<string>();
    let temDuplicataRaiz = false;
    for (const item of bibliotecaTokens) {
      if (seenIds.has(item.id)) { temDuplicataRaiz = true; break; }
      seenIds.add(item.id);
    }

    const idsNaRaiz = new Set(bibliotecaTokens.filter((t: any) => t.tipo === 'token').map((t: any) => t.id));
    const idsEmPastas = new Set<string>();
    for (const item of bibliotecaTokens) {
      if (item.tipo === 'pasta' && item.itens) {
        for (const sub of item.itens) {
          if (sub.tipo === 'token') idsEmPastas.add(sub.id);
        }
      }
    }
    let temTokenEm2Lugares = false;
    for (const id of idsEmPastas) {
      if (idsNaRaiz.has(id)) { temTokenEm2Lugares = true; break; }
    }

    if (!temDuplicataRaiz && !temTokenEm2Lugares) return;

    const uniqueSeen = new Set<string>();
    let fixed = bibliotecaTokens.filter((item: any) => {
      if (uniqueSeen.has(item.id)) return false;
      uniqueSeen.add(item.id);
      return true;
    });

    const idsEmPastasFinal = new Set<string>();
    for (const item of fixed) {
      if (item.tipo === 'pasta' && item.itens) {
        for (const sub of item.itens) {
          if (sub.tipo === 'token') idsEmPastasFinal.add(sub.id);
        }
      }
    }
    fixed = fixed.filter((item: any) => {
      if (item.tipo === 'token' && idsEmPastasFinal.has(item.id)) return false;
      return true;
    });

    const tokenJaVistoEmPasta = new Set<string>();
    fixed = fixed.map((item: any) => {
      if (item.tipo !== 'pasta' || !item.itens) return item;
      return {
        ...item,
        itens: item.itens.filter((sub: any) => {
          if (sub.tipo !== 'token') return true;
          if (tokenJaVistoEmPasta.has(sub.id)) return false;
          tokenJaVistoEmPasta.add(sub.id);
          return true;
        })
      };
    });

    setBibliotecaTokens(fixed);
  }, [bibliotecaTokens, openState]);

  // Cast para evitar erro de tipagem com TokenDesign (que ainda não foi convertido)
  const TokenDesignAny = TokenDesign as any;

  return (
    <TokenDesignAny
      isOpen={openState}
      onClose={onCloseHandler}
      modalRef={modalRef}
      pastaModalRef={pastaModalRef}
      activeTab={activeTab}
      setActiveTab={setActiveTab}
      imagemSelecionada={imagemSelecionada}
      setImagemSelecionada={setImagemSelecionada}
      setImagemBase64={setImagemBase64}
      nomeToken={nomeToken}
      setNomeToken={setNomeToken}
      bibliotecaTokens={bibliotecaTokens}
      setBibliotecaTokens={setBibliotecaTokens}
      modalPastaAberto={modalPastaAberto}
      setModalPastaAberto={setModalPastaAberto}
      pastaAtual={pastaAtual}
      setPastaAtual={setPastaAtual}
      menuContextual={menuContextual}
      setMenuContextual={setMenuContextual}
      menuContextualPasta={menuContextualPasta}
      setMenuContextualPasta={setMenuContextualPasta}
      menuContextualToken={menuContextualToken}
      setMenuContextualToken={setMenuContextualToken}
      pastaRenomeando={pastaRenomeando}
      setPastaRenomeando={setPastaRenomeando}
      novoNomePasta={novoNomePasta}
      setNovoNomePasta={setNovoNomePasta}
      tokenRenomeando={tokenRenomeando}
      setTokenRenomeando={setTokenRenomeando}
      novoNomeToken={novoNomeToken}
      setNovoNomeToken={setNovoNomeToken}
      criandoSubPasta={criandoSubPasta}
      setCriandoSubPasta={setCriandoSubPasta}
      handleDragStart={handleDragStart}
      recortarToken={recortarToken}
      colarToken={colarToken}
      tokenClipboard={tokenClipboard}
      salvarTokenNaBiblioteca={salvarTokenNaBiblioteca}
      criarPasta={criarPasta}
      adicionarItemNaPasta={adicionarItemNaPasta}
      removerItemDaPasta={removerItemDaPasta}
      excluirPasta={excluirPasta}
      excluirToken={excluirToken}
      renomearPasta={renomearPasta}
      renomearToken={renomearToken}
      buscarItensPorPastaPai={buscarItensPorPastaPai}
      iniciarRenomeacaoPasta={iniciarRenomeacaoPasta}
      salvarRenomeacaoPasta={salvarRenomeacaoPasta}
      cancelarRenomeacaoPasta={cancelarRenomeacaoPasta}
      iniciarRenomeacaoToken={iniciarRenomeacaoToken}
      salvarRenomeacaoToken={salvarRenomeacaoToken}
      cancelarRenomeacaoToken={cancelarRenomeacaoToken}
      adicionarItemNaPastaAtual={adicionarItemNaPastaAtual}
      removerItemDaPastaAtual={removerItemDaPastaAtual}
      abrirSubPasta={abrirSubPasta}
      renomearPastaAtual={renomearPastaAtual}
      excluirPastaAtual={excluirPastaAtual}
      criarSubPastaAqui={criarSubPastaAqui}
      historicoPastas={historicoPastas}
      voltarPasta={voltarPasta}
      loading={loading}
    />
  );
}

export { DragDropSystem, TokenModal as default };