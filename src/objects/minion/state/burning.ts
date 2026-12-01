import type { MinionStateUpdateActions } from "./actions";

export function updateBurningState(
    deltaSeconds: number,
    actions: MinionStateUpdateActions,
): void {
    actions.updateBurning(deltaSeconds);
    actions.setCollisionsEnabled(true);
}
