import { useEffect } from "react";

type Callback = () => void;

export function useAtalhosTeclado(handleUndo: Callback, handleRedo: Callback, handleDelete?: Callback): void {
    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            const target = event.target as HTMLElement | null;
            if (target && (target.tagName === "INPUT" ||
                target.tagName === "TEXTAREA" ||
                target.isContentEditable)) {
                return;
            }

            const keyCode = event.keyCode || event.which;
            const ctrlPressed = event.ctrlKey || event.metaKey;

            if (ctrlPressed && keyCode === 90 && !event.shiftKey) {
                event.preventDefault();
                event.stopPropagation();
                handleUndo();
                return;
            }

            if ((ctrlPressed && keyCode === 89) ||
                (ctrlPressed && event.shiftKey && keyCode === 90)) {
                event.preventDefault();
                event.stopPropagation();
                handleRedo();
                return;
            }

            if (handleDelete && (keyCode === 46 || keyCode === 8)) {
                event.preventDefault();
                event.stopPropagation();
                handleDelete();
                return;
            }
        };

        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [handleUndo, handleRedo, handleDelete]);
}
