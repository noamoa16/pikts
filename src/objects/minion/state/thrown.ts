import type { MinionStateUpdateActions } from "./actions";

export function updateThrownState(actions: MinionStateUpdateActions): void {
    if (actions.isThrownLanded()) {
        actions.finishThrow();
    }
    actions.setCollisionsEnabled(true);
}
