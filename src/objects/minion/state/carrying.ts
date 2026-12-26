import { toVector2 } from "../../../core/math";
import { Minion } from "../minion";
import { calcCarriableApproachMoveVector } from "../movement/movement";
import type { MinionStateUpdateActions } from "./actions";

export function updateCarryingState(
    minion: Minion,
    deltaSeconds: number,
    actions: MinionStateUpdateActions,
): void {
    actions.stopMovement();
    if (minion.carried) {
        const carriable = minion.carried;
        const distance = toVector2(minion.position.subtract(carriable.position)).length();
        if (distance > carriable.radius + Minion.FREE_SEARCH_DISTANCE) {
            actions.stopCarrying();
            actions.setCollisionsEnabled(true);
            return;
        }

        const stoppingDistance = carriable.radius + minion.size / 2 + 1 / 32;
        const targetPosition = carriable.getCarrierFormationPosition(minion, stoppingDistance);
        if (targetPosition) {
            const move = calcCarriableApproachMoveVector(
                minion.position,
                targetPosition,
                minion.speed,
                deltaSeconds,
                0,
            );
            const heightDifference = targetPosition.z - minion.position.z;
            move.z = Math.sign(heightDifference) * Math.min(
                minion.speed * deltaSeconds,
                Math.abs(heightDifference),
            );
            actions.moveFor(move, [carriable]);
        }
    }
    // Carriers should not block one another or the carried object. Collision
    // events remain enabled separately, so hazards such as Flame still trigger.
    actions.setCollisionsEnabled(false);
}
