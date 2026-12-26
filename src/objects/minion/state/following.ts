import { Minion } from "../minion";
import {
    calcEnemyAvoidanceMoveVector,
    calcMinionCursorFormationMoveVector,
    calcMinionFollowMoveVector,
    calcMinionHoldFormationMoveVector,
} from "../movement/movement";
import type { MinionStateUpdateActions } from "./actions";
import { PlantState } from "../appearance/plant";
import { moveFollowingLeavesAside } from "../movement/separation";

export function updateFollowingState(
    minion: Minion,
    deltaSeconds: number,
    actions: MinionStateUpdateActions,
): void {
    if (!minion.follower) {
        actions.setCollisionsEnabled(true);
        return;
    }

    const followingMinions = actions.getFollowingMinions();
    const colorMinions = minion.follower.hasHoldingMinion || minion.follower.formationActive
        ? followingMinions
            .filter(other => other.minionColor === minion.minionColor)
            .sort((a, b) => a.id - b.id)
        : [];
    const followingColors = [...new Set(followingMinions.map(other => other.minionColor))];
    const formationColors = minion.follower.heldMinionColor === null
        ? Minion.COLOR_ORDER
        : [
            ...Minion.COLOR_ORDER.slice(Minion.COLOR_ORDER.indexOf(minion.follower.heldMinionColor)),
            ...Minion.COLOR_ORDER.slice(0, Minion.COLOR_ORDER.indexOf(minion.follower.heldMinionColor)),
        ];
    const orderedFollowingColors = formationColors.filter(color => followingColors.includes(color));
    const formationSlotIndex = orderedFollowingColors
        .slice(0, orderedFollowingColors.indexOf(minion.minionColor))
        .reduce((count, color) => count + followingMinions.filter(other => other.minionColor === color).length, 0)
        + Number(minion.follower.hasHoldingMinion)
        + Math.max(0, colorMinions.findIndex(other => other === minion));
    const moveVector = minion.follower.formationActive
        ? calcMinionCursorFormationMoveVector(
            minion.groundingPosition,
            minion.follower.groundingPosition,
            minion.follower.cursor.unrotatedPosition,
            formationSlotIndex,
            followingMinions.length + Number(minion.follower.hasHoldingMinion),
            minion.speed,
            deltaSeconds,
        )
        : minion.follower.hasHoldingMinion
            ? calcMinionHoldFormationMoveVector(
            minion.groundingPosition,
            minion.follower.groundingPosition,
            minion.follower.rotation.z,
            minion.minionColor,
            minion.follower.heldMinionColor ?? minion.minionColor,
            minion.speed,
            deltaSeconds,
            Math.max(0, colorMinions.findIndex(other => other === minion)),
            colorMinions.length,
            followingColors,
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
    const leavesInGroup = minion.plantState === PlantState.flower
        ? followingMinions.filter(other => other.plantState === PlantState.leaf)
        : [];
    actions.moveFor(
        combinedMove,
        [...overlappingEnemies, ...leavesInGroup],
        minion.follower.hasHoldingMinion || minion.follower.formationActive || leavesInGroup.length > 0,
    );
    if (leavesInGroup.length > 0) {
        moveFollowingLeavesAside(minion, leavesInGroup, combinedMove);
    }
    if (combinedMove.lengthSquared() === 0) {
        actions.separateFromOverlappingEntities(deltaSeconds);
    }
    actions.setCollisionsEnabled(true);
}
