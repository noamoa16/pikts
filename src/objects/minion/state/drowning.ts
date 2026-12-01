import type { MinionStateUpdateActions } from "./actions";

export function updateDrowningState(
    deltaSeconds: number,
    actions: MinionStateUpdateActions,
): void {
    actions.updateDrowning(deltaSeconds);
    actions.setCollisionsEnabled(true);
}
