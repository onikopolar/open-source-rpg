import { useRef, useState, useCallback } from "react";

class GerenciadorDesfazerRefazer<T> {
    private history: T[];
    private future: T[];

    constructor(initialState: T) {
        this.history = [initialState];
        this.future = [];
    }

    push(newState: T): void {
        this.history.push(newState);
        this.future = [];
    }

    undo(): T | null {
        if (this.history.length < 2) return null;
        const currentState = this.history.pop()!;
        this.future.push(currentState);
        return this.history[this.history.length - 1];
    }

    redo(): T | null {
        if (this.future.length === 0) return null;
        const nextState = this.future.pop()!;
        this.history.push(nextState);
        return nextState;
    }

    canUndo(): boolean {
        return this.history.length > 1;
    }

    canRedo(): boolean {
        return this.future.length > 0;
    }

    resetHistory(newState: T): void {
        this.history = [newState];
        this.future = [];
    }
}

export function useDesfazerRefazer<T>(initialState: T) {
    const managerRef = useRef<GerenciadorDesfazerRefazer<T> | null>(null);

    if (!managerRef.current) {
        managerRef.current = new GerenciadorDesfazerRefazer<T>(initialState);
    }

    const [state, setState] = useState<T>(initialState);

    const setStateDirect = useCallback((newState: T) => {
        setState(newState);
    }, []);

    const push = useCallback((newState: T) => {
        managerRef.current!.push(newState);
        setState(newState);
    }, []);

    const undo = useCallback(() => {
        const previousState = managerRef.current!.undo();
        if (previousState) {
            setState(previousState);
        }
        return previousState;
    }, []);

    const redo = useCallback(() => {
        const nextState = managerRef.current!.redo();
        if (nextState) {
            setState(nextState);
        }
        return nextState;
    }, []);

    const resetHistory = useCallback((newState: T) => {
        managerRef.current!.resetHistory(newState);
        setState(newState);
    }, []);

    return {
        state,
        push,
        undo,
        redo,
        canUndo: managerRef.current!.canUndo(),
        canRedo: managerRef.current!.canRedo(),
        setStateDirect,
        resetHistory,
    };
}
