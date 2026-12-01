import { Minion } from "../minion";
import type { MinionStateUpdateActions } from "./actions";

export function updateHeldState(
    minion: Minion,
    actions: MinionStateUpdateActions,
): void {
    if (minion.follower) {
        actions.updateHeldPosition();
        actions.setCollisionsEnabled(false);
        return;
    }
    actions.setCollisionsEnabled(true);
}
