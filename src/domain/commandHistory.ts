import type { EntityId, WorldProject } from './model';

export interface ProjectSessionSnapshot {
    readonly project: WorldProject;
    readonly activeBranchId: EntityId;
}

export interface ProjectCommand {
    readonly label: string;
    readonly before: ProjectSessionSnapshot;
    readonly after: ProjectSessionSnapshot;
}

export class ProjectCommandHistory {
    private undoStack: ProjectCommand[] = [];
    private redoStack: ProjectCommand[] = [];

    constructor(private readonly limit = 100) {
        if (!Number.isSafeInteger(limit) || limit < 1) throw new RangeError('命令历史上限必须是正整数');
    }

    get canUndo(): boolean { return this.undoStack.length > 0; }
    get canRedo(): boolean { return this.redoStack.length > 0; }
    get undoLabel(): string { return this.undoStack.at(-1)?.label ?? ''; }
    get redoLabel(): string { return this.redoStack.at(-1)?.label ?? ''; }

    record(command: ProjectCommand): void {
        if (command.before.project === command.after.project && command.before.activeBranchId === command.after.activeBranchId) return;
        this.undoStack.push(command);
        if (this.undoStack.length > this.limit) this.undoStack.shift();
        this.redoStack = [];
    }

    undo(): ProjectSessionSnapshot | null {
        const command = this.undoStack.pop();
        if (!command) return null;
        this.redoStack.push(command);
        return command.before;
    }

    redo(): ProjectSessionSnapshot | null {
        const command = this.redoStack.pop();
        if (!command) return null;
        this.undoStack.push(command);
        return command.after;
    }

    clear(): void { this.undoStack = []; this.redoStack = []; }
}
