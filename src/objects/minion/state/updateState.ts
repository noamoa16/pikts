import { Minion } from "../minion";
import { MinionState } from "./index";
import { updateAttackState } from "./attack";
import { updateBurningState } from "./burning";
import { updateCarryingState } from "./carrying";
import { updateFollowingState } from "./following";
import { updateDrowningState } from "./drowning";
import { updateFreeState } from "./free";
import { updateHeldState } from "./held";
import { updateThrownState } from "./thrown";
import type { MinionStateUpdateActions } from "./actions";

export type { MinionStateUpdateActions } from "./actions";

/** 現在の状態に対応する更新処理へ振り分ける。 */
export function updateMinionState(
    minion: Minion,
    deltaSeconds: number,
    actions: MinionStateUpdateActions,
): void {
    switch (minion.state) {
        case MinionState.following:
            updateFollowingState(minion, deltaSeconds, actions);
            return;
        case MinionState.held:
            updateHeldState(minion, actions);
            return;
        case MinionState.thrown:
            updateThrownState(actions);
            return;
        case MinionState.free:
            updateFreeState(minion, deltaSeconds, actions);
            return;
        case MinionState.carrying:
            updateCarryingState(minion, deltaSeconds, actions);
            return;
        case MinionState.attack:
            updateAttackState(minion, deltaSeconds, actions);
            return;
        case MinionState.burning:
            updateBurningState(deltaSeconds, actions);
            return;
        case MinionState.drowning:
            updateDrowningState(deltaSeconds, actions);
            return;
        default:
            actions.setCollisionsEnabled(true);
    }
}
