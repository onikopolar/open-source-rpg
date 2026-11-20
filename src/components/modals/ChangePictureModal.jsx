// Arquivo: src/components/modals/ChangePictureModal.jsx
// Versão: 7.0.0 - Proposta B: dois slots no topo, "Aplicar recorte" e um único botão de salvar (rodapé)

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { withStyles } from '@mui/styles';
import {
    TextField, Dialog, DialogActions, DialogContent,
    DialogTitle, Button, Grid, Tabs, Tab,
    Box, IconButton, Typography, useMediaQuery
} from '@mui/material';
import Cropper from 'react-easy-crop';
import { Close as CloseIcon, CloudUpload as UploadIcon, Check as CheckIcon } from '@mui/icons-material';

import { api } from '../../utils';

const TYPES = ['standard', 'injured'];
const LABELS = { standard: 'Imagem Padrao', injured: 'Imagem Machucada' };
const SHORT_LABELS = { standard: 'Padrao', injured: 'Machucada' };
const urlKey = (type) => `${type}_character_picture_url`;
const base64Key = (type) => `${type}_base64`;

const styles = theme => ({
    cropContainer: {
        position: 'relative',
        width: '100%',
        height: 'clamp(130px, 24vh, 200px)',
        background: '#333',
        marginTop: 4,
    },
    controls: {
        marginTop: 4,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
    },
    sliderContainer: {
        display: 'flex',
        alignItems: 'center',
        marginTop: 2,
        width: '100%',
    },
    cropButtons: {
        display: 'flex',
        gap: 8,
        width: '100%',
        marginTop: 6,
    },
    slider: {
        flex: 1,
        marginLeft: 10,
        marginRight: 10,
    },
    uploadArea: {
        border: '2px dashed #ccc',
        borderRadius: 4,
        padding: 20,
        textAlign: 'center',
        cursor: 'pointer',
        marginTop: 4,
        '&:hover': {
            borderColor: theme.palette.primary.main,
        },
    },
    tabPanel: {
        paddingTop: 8,
    },
    sectionHeader: {
        display: 'flex',
        alignItems: 'center',
        marginBottom: 8,
        paddingBottom: 4,
        borderBottom: '1px solid #e0e0e0',
    },
    infoBox: {
        padding: '0 0 2px 0',
        fontSize: '0.8rem',
        color: '#e6e6e6',
        lineHeight: 1.4,
    },
    slotsRow: {
        display: 'flex',
        gap: 12,
    },

    slot: {
        flex: 1,
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        padding: 8,
        minWidth: 0,
        [theme.breakpoints.down('sm')]: {
            gap: 8,
            padding: 6,
        },
        border: '2px solid #696969ff',
        borderRadius: 4,
        cursor: 'pointer',
        outline: 'none',
        '&:hover': {
            borderColor: theme.palette.primary.light,
        },
        '&:focus-visible': {
            borderColor: theme.palette.primary.main,
        },
    },
    slotSelected: {
        borderColor: theme.palette.primary.main,
    },
    slotThumb: {
        width: 42,
        height: 60,
        flexShrink: 0,
        [theme.breakpoints.down('sm')]: {
            width: 34,
            height: 48,
        },
        borderRadius: 4,
        background: '#333',
        border: '1px solid #696969ff',
        overflow: 'hidden',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: '#888',
        '& img': {
            width: '100%',
            height: '100%',
            objectFit: 'cover',
        },
    },
    badge: {
        display: 'inline-block',
        marginTop: 4,
        padding: '1px 8px',
        borderRadius: 12,
        fontSize: '0.72rem',
        fontWeight: 'bold',
        color: '#fff',
    },
    badgePending: {
        backgroundColor: '#ed6c02',
    },
    badgeSaved: {
        backgroundColor: '#4caf50',
    },
    badgeEmpty: {
        backgroundColor: '#696969',
    },
    pendingNote: {
        marginRight: 'auto',
        marginLeft: 8,
        [theme.breakpoints.down('sm')]: {
            flexBasis: '100%',
            margin: '0 0 6px 0',
        },
        color: '#ffb74d',
        fontSize: '0.8rem',
    },
});

function ChangePictureModal({
    classes,
    handleClose,
    character,
    onPictureChange
}) {
    const isMobile = useMediaQuery((t) => t.breakpoints.down('sm'));
    const [activeTab, setActiveTab] = useState('upload');
    const [pictureURLs, setPictureURLs] = useState({
        standard_character_picture_url: '',
        injured_character_picture_url: ''
    });

    const [base64Images, setBase64Images] = useState({
        standard_base64: null,
        injured_base64: null
    });

    // Recortes aplicados mas ainda nao enviados: { standard: { blob, previewUrl } | null, injured: ... }
    const [pending, setPending] = useState({ standard: null, injured: null });
    const [target, setTarget] = useState('standard');

    const [imageSrc, setImageSrc] = useState(null);
    const [crop, setCrop] = useState({ x: 0, y: 0 });
    const [zoom, setZoom] = useState(1);
    const [croppedAreaPixels, setCroppedAreaPixels] = useState(null);
    const [uploading, setUploading] = useState(false);

    const fileInputRef = useRef(null);
    const pendingRef = useRef(pending);

    useEffect(() => {
        pendingRef.current = pending;
    }, [pending]);

    // Libera as URLs temporarias ao fechar o modal
    useEffect(() => {
        return () => {
            TYPES.forEach((type) => {
                const item = pendingRef.current[type];
                if (item) URL.revokeObjectURL(item.previewUrl);
            });
        };
    }, []);

    useEffect(() => {
        if (!character) return;

        setPictureURLs({
            standard_character_picture_url: character.standard_character_picture_url || '',
            injured_character_picture_url: character.injured_character_picture_url || ''
        });

        setBase64Images({
            standard_base64: character.standard_character_image || null,
            injured_base64: character.injured_character_image || null
        });
    }, [character]);

    const onCropComplete = useCallback((croppedArea, pixels) => {
        setCroppedAreaPixels(pixels);
    }, []);

    const createImage = (url) =>
        new Promise((resolve, reject) => {
            const image = new Image();
            image.addEventListener('load', () => resolve(image));
            image.addEventListener('error', (error) => reject(error));
            image.setAttribute('crossOrigin', 'anonymous');
            image.src = url;
        });

    const getCroppedImg = async (src, pixelCrop) => {
        const image = await createImage(src);
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');

        canvas.width = 420;
        canvas.height = 600;

        ctx.drawImage(
            image,
            pixelCrop.x,
            pixelCrop.y,
            pixelCrop.width,
            pixelCrop.height,
            0,
            0,
            420,
            600
        );

        return new Promise((resolve) => {
            canvas.toBlob((blob) => resolve(blob), 'image/png');
        });
    };

    const discardPending = (type) => {
        const item = pendingRef.current[type];
        if (item) URL.revokeObjectURL(item.previewUrl);
        setPending(prev => ({ ...prev, [type]: null }));
    };

    const getPreviewUrl = (type) =>
        pending[type]?.previewUrl ||
        base64Images[base64Key(type)] ||
        pictureURLs[urlKey(type)];

    const hasPreview = (type) => !!getPreviewUrl(type);

    const pendingCount = TYPES.filter((type) => pending[type]).length;

    // URL digitada/alterada em relacao ao que o personagem ja tem salvo
    const urlsChanged = TYPES.some(
        (type) => (pictureURLs[urlKey(type)] || '') !== ((character && character[urlKey(type)]) || '')
    );
    const hasChanges = pendingCount > 0 || urlsChanged;

    const handleSelectSlot = (type) => {
        setTarget(type);
        // Se ja existe um recorte aberto, o slot apenas muda o destino
        if (imageSrc) return;
        if (fileInputRef.current) {
            fileInputRef.current.value = '';
            fileInputRef.current.click();
        }
    };

    const handleFileChange = (e) => {
        if (e.target.files && e.target.files.length > 0) {
            const file = e.target.files[0];
            const reader = new FileReader();
            reader.addEventListener('load', () => {
                setCrop({ x: 0, y: 0 });
                setZoom(1);
                setImageSrc(reader.result);
            });
            reader.readAsDataURL(file);
        }
    };

    const handleCancelCrop = () => {
        setImageSrc(null);
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    const handleApplyCrop = async () => {
        if (!imageSrc || !croppedAreaPixels) {
            window.alert('Selecione e ajuste a imagem primeiro!');
            return;
        }

        try {
            const blob = await getCroppedImg(imageSrc, croppedAreaPixels);
            if (!blob) throw new Error('Nao foi possivel gerar a imagem.');

            const previewUrl = URL.createObjectURL(blob);

            const previous = pendingRef.current[target];
            if (previous) URL.revokeObjectURL(previous.previewUrl);

            setPending(prev => ({ ...prev, [target]: { blob, previewUrl } }));
            // O upload substitui a URL externa desse slot (mesmo comportamento da versao anterior)
            setPictureURLs(prev => ({ ...prev, [urlKey(target)]: '' }));

            setImageSrc(null);
            if (fileInputRef.current) fileInputRef.current.value = '';
        } catch (error) {
            console.error('[ChangePictureModal] Erro ao aplicar recorte:', error);
            window.alert('Erro ao aplicar o recorte: ' + (error.message || 'Erro desconhecido.'));
        }
    };

    const handleUrlChange = (type, value) => {
        setPictureURLs(prev => ({ ...prev, [urlKey(type)]: value }));
        // Ultima acao vence: digitar uma URL descarta o recorte pendente desse slot
        if (value && pending[type]) discardPending(type);
    };

    const submit = async () => {
        if (!character || !character.id) {
            window.alert('Personagem nao encontrado!');
            return;
        }

        if (!hasPreview('standard')) {
            window.alert('Defina a imagem padrao! Voce pode usar upload ou URL.');
            return;
        }

        const allowedWebsites = ['discord', 'imgur'];
        for (const type of TYPES) {
            const url = pictureURLs[urlKey(type)];
            if (url && !url.startsWith("/uploads/") && !allowedWebsites.some(website => url.includes(website))) {
                window.alert(`URL da ${LABELS[type].toLowerCase()} invalida! Use apenas Imgur ou Discord.`);
                return;
            }
        }

        setUploading(true);
        try {
            // 1. Declaramos a variável AQUI para não dar erro!
            let finalUrls = {
                standard_character_picture_url: pictureURLs.standard_character_picture_url || '',
                injured_character_picture_url: pictureURLs.injured_character_picture_url || ''
            };

            for (const type of TYPES) {
                const item = pending[type];
                if (!item) continue;

                const formData = new FormData();
                formData.append('image', item.blob, 'character-image.png');
                formData.append('characterId', character.id.toString());
                formData.append('type', type);

                const response = await api.post('/uploads/character-image', formData, {
                    headers: { 'Content-Type': 'multipart/form-data' }
                });

                // Atualiza a variável e o estado
                const newUrl = response.data.url;
                finalUrls[urlKey(type)] = newUrl;

                setBase64Images(prev => ({ ...prev, [base64Key(type)]: newUrl }));
                discardPending(type);
            }

            // 2. Salva no banco de dados
            await api.put(`/character/${character.id}`, {
                standard_character_picture_url: finalUrls.standard_character_picture_url || null,
                injured_character_picture_url: finalUrls.injured_character_picture_url || null
            });

            // 3. Prepara o objeto atualizado para avisar o React
            const updatedCharacter = {
                ...character,
                standard_character_picture_url: finalUrls.standard_character_picture_url || null,
                injured_character_picture_url: finalUrls.injured_character_picture_url || null,
                standard_character_image: null,
                injured_character_image: null
            };

            // 4. Dispara o callback ou força a atualização
            if (typeof onPictureChange === 'function') {
                onPictureChange(updatedCharacter); // Atualiza na hora
            } else {
                // Fallback para a tela da Ficha que não passa a função
                console.warn('[ChangePictureModal] onPictureChange não definido. Forçando reload.');
                window.location.reload();
            }

            handleClose();
        } catch (error) {
            console.error('[ChangePictureModal] Erro ao salvar:', error.response?.data || error);
            window.alert('Erro ao salvar: ' + (error.message || 'Erro desconhecido. Verifique o console.'));
        } finally {
            setUploading(false);
        }
    };

    const renderSlot = (type) => {
        const url = getPreviewUrl(type);
        const status = pending[type] ? 'pending' : (url ? 'saved' : 'empty');
        const badgeClass = {
            pending: classes.badgePending,
            saved: classes.badgeSaved,
            empty: classes.badgeEmpty,
        }[status];
        const badgeText = {
            pending: 'Nao salvo',
            saved: 'Salva',
            empty: type === 'injured' ? 'Opcional' : 'Vazia'
        }[status];

        return (
            <Box
                key={type}
                role="button"
                tabIndex={0}
                className={`${classes.slot} ${target === type ? classes.slotSelected : ''}`}
                onClick={() => handleSelectSlot(type)}
                onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleSelectSlot(type);
                    }
                }}
            >
                <Box className={classes.slotThumb}>
                    {url ? <img src={url} alt={LABELS[type]} /> : <UploadIcon sx={{ fontSize: 20 }} />}
                </Box>
                <Box>
                    <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                        {SHORT_LABELS[type]}
                    </Typography>
                    <span className={`${classes.badge} ${badgeClass}`}>{badgeText}</span>
                </Box>
            </Box>
        );
    };

    const renderUrlSection = (type, autoFocus) => (
        <Grid item xs={12}>
            <Box className={classes.sectionHeader}>
                <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                    {LABELS[type]}
                </Typography>
                {hasPreview(type) && (
                    <Typography variant="caption" sx={{ color: '#4caf50', fontWeight: 700, ml: 1 }}>
                        <CheckIcon sx={{ fontSize: 14, mr: 0.25, verticalAlign: 'middle' }} />
                        Carregada
                    </Typography>
                )}
            </Box>

            {hasPreview(type) && (
                <Box sx={{ textAlign: 'center', mb: 1 }}>
                    <Box component="img" src={getPreviewUrl(type)}
                        sx={{ maxWidth: '100%', maxHeight: { xs: 130, sm: 180 }, borderRadius: 1, border: '2px solid #696969ff' }} />
                </Box>
            )}

            <TextField
                autoFocus={autoFocus && !isMobile}
                label={`URL da ${LABELS[type]}`}
                type="text"
                fullWidth
                variant="outlined"
                size="small"
                value={pictureURLs[urlKey(type)]}
                onChange={({ target: input }) => handleUrlChange(type, input.value)}
                helperText="Cole uma URL do Imgur ou Discord"
                placeholder="https://i.imgur.com/..."
            />
        </Grid>
    );

    return (
        <Dialog
            open={true}
            onClose={handleClose}
            maxWidth="md"
            fullWidth
            sx={{
                '& .MuiDialog-paper': {
                    margin: { xs: '12px', sm: '32px' },
                    width: { xs: 'calc(100% - 24px)', sm: 'calc(100% - 64px)' },
                    maxHeight: { xs: 'calc(100% - 24px)', sm: 'calc(100% - 64px)' },
                    display: 'flex',
                    flexDirection: 'column',
                },
            }}
        >
            <DialogTitle sx={{ pr: 6, py: { xs: 1.5, sm: 2 }, fontSize: { xs: '1.1rem', sm: '1.25rem' } }}>
                Alterar imagens do personagem
                <IconButton
                    aria-label="close"
                    onClick={handleClose}
                    sx={{
                        position: 'absolute',
                        right: 8,
                        top: 8,
                    }}
                >
                    <CloseIcon />
                </IconButton>
            </DialogTitle>
            <DialogContent sx={{ px: { xs: 1.5, sm: 3 } }}>
                <Tabs
                    value={activeTab}
                    onChange={(e, newValue) => setActiveTab(newValue)}
                    variant={isMobile ? 'fullWidth' : 'standard'}
                >
                    <Tab value="upload" label="Upload + Crop" />
                    <Tab value="url" label={isMobile ? 'Por URL' : 'Por URL (Imgur/Discord)'} />
                </Tabs>

                <Box className={classes.tabPanel}>
                    {activeTab === 'url' ? (
                        <Grid container spacing={isMobile ? 1 : 2}>
                            <Grid item xs={12}>
                                <Box className={classes.infoBox}>
                                    <Typography variant="body2">
                                        <strong>Modo URL:</strong> Cole links do Imgur ou Discord. As imagens devem estar em <strong>420x600 (PNG)</strong>.
                                        Use este modo para links externos que ja existem.
                                    </Typography>
                                </Box>
                            </Grid>

                            {renderUrlSection('standard', true)}
                            {renderUrlSection('injured', false)}
                        </Grid>
                    ) : (
                        <Grid container spacing={1}>
                            <Grid item xs={12}>
                                <Box className={classes.infoBox}>
                                    <Typography variant="body2" sx={{ fontSize: 'inherit', lineHeight: 'inherit' }}>
                                        <strong>Modo Upload:</strong> Clique em um dos espacos abaixo, escolha a imagem e ajuste o recorte.
                                        Nada e enviado ate voce clicar em <strong>Salvar Todas as Alteracoes</strong>.
                                        Somente a imagem padrao e obrigatoria. Formatos aceitos: JPG, PNG, GIF (convertido para PNG 420x600).
                                    </Typography>
                                </Box>
                            </Grid>

                            <Grid item xs={12}>
                                <Box className={classes.slotsRow}>
                                    {TYPES.map(renderSlot)}
                                </Box>
                            </Grid>

                            <input
                                ref={fileInputRef}
                                accept="image/*"
                                type="file"
                                onChange={handleFileChange}
                                style={{ display: 'none' }}
                                id="upload-image"
                            />

                            {!imageSrc && (
                                <Grid item xs={12}>
                                    <label htmlFor="upload-image">
                                        <Box className={classes.uploadArea}>
                                            <UploadIcon sx={{ fontSize: 40, color: '#888', mb: 1 }} />
                                            <Typography>
                                                Clique para selecionar a {LABELS[target].toLowerCase()}
                                            </Typography>
                                            <Typography variant="caption" color="text.secondary">
                                                Formatos: JPG, PNG, GIF
                                            </Typography>
                                        </Box>
                                    </label>
                                </Grid>
                            )}

                            {imageSrc && (
                                <>
                                    <Grid item xs={12}>
                                        <Box className={classes.cropContainer}>
                                            <Cropper image={imageSrc} crop={crop} zoom={zoom} aspect={420 / 600}
                                                onCropChange={setCrop} onCropComplete={onCropComplete} onZoomChange={setZoom} />
                                        </Box>
                                        <Box className={classes.controls}>
                                            <Box className={classes.sliderContainer}>
                                                <Typography variant="body2" sx={{ mr: 1 }}>Zoom:</Typography>
                                                <input type="range" value={zoom} min={1} max={3} step={0.1}
                                                    className={classes.slider}
                                                    onChange={(e) => setZoom(parseFloat(e.target.value))} />
                                            </Box>
                                            <Box className={classes.cropButtons}>
                                                <Button size="small" color="secondary" sx={{ flex: 1 }} onClick={handleCancelCrop}>
                                                    {isMobile ? 'Cancelar' : 'Cancelar recorte'}
                                                </Button>
                                                <Button size="small" variant="contained" sx={{ flex: 2 }} onClick={handleApplyCrop}>
                                                    Aplicar em {isMobile ? SHORT_LABELS[target] : LABELS[target]}
                                                </Button>
                                            </Box>
                                        </Box>
                                    </Grid>
                                </>
                            )}
                        </Grid>
                    )}
                </Box>
            </DialogContent>
            <DialogActions sx={{ flexWrap: 'wrap', px: { xs: 1.5, sm: 3 } }}>
                {hasChanges && (
                    <Typography className={classes.pendingNote}>
                        {pendingCount === 0
                            ? 'URL alterada, nao salva'
                            : (pendingCount === 1 ? '1 alteracao nao salva' : `${pendingCount} alteracoes nao salvas`)}
                    </Typography>
                )}
                <Button
                    onClick={handleClose}
                    color="secondary"
                    disabled={uploading}
                    sx={{ flex: { xs: 1, sm: 'none' } }}
                >
                    Cancelar
                </Button>
                <Button
                    onClick={submit}
                    variant="contained"
                    color="primary"
                    disabled={uploading || !hasChanges}
                    sx={{ flex: { xs: 2, sm: 'none' } }}
                >
                    {uploading ? 'Salvando...' : (isMobile ? 'Salvar tudo' : 'Salvar Todas as Alterações')}
                </Button>
            </DialogActions>
        </Dialog>
    );
}

export default withStyles(styles)(ChangePictureModal);