import { Minion } from "../minion";
import { calcEnemyAvoidanceMoveVector, calcMinionFollowMoveVector, calcMinionHoldFormationMoveVector } from "../movement/movement";
import type { MinionStateUpdateActions } from "./actions";

export function updateFollowingState(
    minion: Minion,
    deltaSeconds: number,
    actions: MinionStateUpdateActions,
): void {
    if (!minion.follower) {
        actions.setCollisionsEnabled(true);
        return;
    }

    const moveVector = minion.follower.hasHoldingMinion
        ? calcMinionHoldFormationMoveVector(
            minion.groundingPosition,
            minion.follower.groundingPosition,
            minion.follower.rotation.z,
            minion.minionColor,
            minion.follower.heldMinionColor ?? minion.minionColor,
            minion.speed,
            deltaSeconds,
        )
        : calcMinionFollowMoveVector(
            minion.groundingPosition,
            minion.follower.groundingPosition,
            minion.speed,
            deltaSeconds,
        );
    const nearbyEnemies = actions.getNearbyEnemies(Minion.FOLLOW_ENEMY_AVOIDANCE_DISTANCE);
    const avoidanceVector = calcEnemyAvoidanceMoveVector(
        minion,
        nearbyEnemies,
        minion.speed,
        deltaSeconds,
    );
    const combinedMove = moveVector.add(avoidanceVector);
    const maxMoveDistance = minion.speed * deltaSeconds;
    if (combinedMove.length() > maxMoveDistance && maxMoveDistance > 0) {
        combinedMove.normalize().scaleInPlace(maxMoveDistance);
    }
    const overlappingEnemies = nearbyEnemies.filter(enemy =>
        minion.distanceToSurface(enemy) <= 0,
    );
    actions.moveFor(combinedMove, overlappingEnemies);
    if (combinedMove.lengthSquared() === 0) {
        actions.separateFromOverlappingEntities(deltaSeconds);
    }
    actions.setCollisionsEnabled(true);
}
