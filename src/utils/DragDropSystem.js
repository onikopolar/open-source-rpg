// src/utils/DragDropSystem.js
//
// Sistema UNIFICADO de drag & drop para o tabletop.
// A biblioteca de tokens usa React DnD e marca seu container com
// data-isolated; drops dentro dele nunca chegam ao tabletop.

const DragDropSystem = {
    zones: new Map(),

    registerZone(id, element, handlers = {}) {
        if (!element) return;
        DragDropSystem.zones.set(id, { element, handlers });
    },

    unregisterZone(id) {
        DragDropSystem.zones.delete(id);
    },

    _isIgnoredTarget(event) {
        const t = event.target;
        if (!(t instanceof Element)) return false;
        if (t.closest('input, textarea, select, [contenteditable="true"]')) return true;
        if (t.closest('[data-isolated]')) return true;
        return false;
    },

    handleDragOver(event) {
        if (DragDropSystem._isIgnoredTarget(event)) return;
        const types = event.dataTransfer ? Array.from(event.dataTransfer.types) : [];
        const hasFiles = types.includes('Files');
        const hasJson = types.includes('application/json');
        if (hasFiles || hasJson) {
            event.preventDefault();
            event.dataTransfer.dropEffect = hasFiles ? 'copy' : 'move';
        }
    },

    handleDrop(event) {
        if (event.__dndHandled) return;
        if (DragDropSystem._isIgnoredTarget(event)) return;

        const zone = DragDropSystem._findZone(event);

        // 1. JSON
        let raw = '';
        try {
            raw = event.dataTransfer.getData('application/json');
        } catch {
            raw = '';
        }
        if (raw) {
            let dados;
            try {
                dados = JSON.parse(raw);
            } catch (e) {
                console.error('[DragDropSystem] JSON invalido:', e);
                return;
            }
            if (zone?.handlers.onJsonDrop) {
                event.preventDefault();
                event.__dndHandled = true;
                zone.handlers.onJsonDrop(dados, event);
            }
            return;
        }

        // 2. Arquivo
        const files = event.dataTransfer?.files;
        if (files && files.length > 0) {
            const file = Array.from(files).find((f) => f.type.startsWith('image/'));
            if (!file) return;
            if (zone?.handlers.onFileDrop) {
                event.preventDefault();
                event.__dndHandled = true;
                zone.handlers.onFileDrop(file, event);
                return;
            }
            for (const [, z] of DragDropSystem.zones) {
                if (z.handlers.onFileDrop) {
                    event.preventDefault();
                    event.__dndHandled = true;
                    z.handlers.onFileDrop(file, event);
                    return;
                }
            }
        }
    },

    _findZone(event) {
        let best = null;
        let bestArea = Infinity;
        for (const [id, zone] of DragDropSystem.zones) {
            const el = zone.element;
            if (!el || !document.body.contains(el)) {
                DragDropSystem.zones.delete(id);
                continue;
            }
            try {
                const rect = el.getBoundingClientRect();
                if (
                    event.clientX >= rect.left &&
                    event.clientX <= rect.right &&
                    event.clientY >= rect.top &&
                    event.clientY <= rect.bottom
                ) {
                    const area = rect.width * rect.height;
                    if (area < bestArea) {
                        bestArea = area;
                        best = { id, ...zone };
                    }
                }
            } catch {}
        }
        return best;
    },

    _connectedElements: new WeakSet(),

    connectListeners(el) {
        if (!el || DragDropSystem._connectedElements.has(el)) return;
        el.addEventListener('dragover', DragDropSystem.handleDragOver);
        el.addEventListener('drop', DragDropSystem.handleDrop);
        DragDropSystem._connectedElements.add(el);
    },

    disconnectListeners(el) {
        if (!el || !DragDropSystem._connectedElements.has(el)) return;
        el.removeEventListener('dragover', DragDropSystem.handleDragOver);
        el.removeEventListener('drop', DragDropSystem.handleDrop);
        DragDropSystem._connectedElements.delete(el);
    },

    _isolatedElements: new WeakMap(),

    isolateElement(el) {
        if (!el || DragDropSystem._isolatedElements.has(el)) return;
        const stop = (e) => e.stopPropagation();
        const passiveEvents = new Set(['wheel', 'touchstart', 'touchmove']);
        const events = [
            'wheel',
            'mousedown',
            'mousemove',
            'mouseup',
            'touchstart',
            'touchmove',
            'touchend',
        ];
        for (const name of events) {
            el.addEventListener(name, stop, passiveEvents.has(name) ? { passive: true } : undefined);
        }
        el.setAttribute('data-isolated', 'true');
        DragDropSystem._isolatedElements.set(el, { stop, events });
    },

    releaseElement(el) {
        const data = DragDropSystem._isolatedElements.get(el);
        if (!data) return;
        for (const name of data.events) {
            el.removeEventListener(name, data.stop);
        }
        el.removeAttribute('data-isolated');
        DragDropSystem._isolatedElements.delete(el);
    },
};

export default DragDropSystem;
