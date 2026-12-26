import { Vector2, Vector3 } from "#vendor/babylon";
import { hashInt32, rotate2D, toVector2, toVector3 } from "../../../core/math";
import { Entity } from "../../entity";
import { MinionColor } from "../color";

/**
 * Minion が Player に対して追従する際の移動ベクトルを計算
 * 距離を `MIN_DISTANCE` (0.5) 〜 `MAX_DISTANCE` (1.0) の範囲に収める方向に移動
 */
export function calcMinionFollowMoveVector(
    minionPosition: Vector3,
    playerPosition: Vector3,
    speed: number,
    deltaSeconds: number,
): Vector3 {
    const MAX_DISTANCE = 1.0;
    const MIN_DISTANCE = 0.5;
    const minionPosition2d = toVector2(minionPosition);
    const targetPosition = toVector2(playerPosition);
    const toTarget = targetPosition.subtract(minionPosition2d);
    const distance = toTarget.length();

    // 距離が遠すぎる場合は近付こうとする
    if (distance > MAX_DISTANCE) {
        return toVector3(toTarget
            .normalize()
            .scale(Math.min(speed * deltaSeconds, distance - MAX_DISTANCE)));
    }
    //距離が近すぎる場合は離れようとする
    if (distance < MIN_DISTANCE) {
        if(distance === 0) return Vector3.Zero();
        return toVector3(minionPosition2d
            .subtract(targetPosition)
            .normalize()
            .scale(Math.min(speed * deltaSeconds, MIN_DISTANCE - distance)));
    }

    return Vector3.Zero();
}

/** Held by the player: form a line behind them in color order. */
export function calcMinionHoldFormationMoveVector(
    minionPosition: Vector3,
    playerPosition: Vector3,
    playerRotation: number,
    color: MinionColor,
    heldColor: MinionColor,
    speed: number,
    deltaSeconds: number,
    sameColorIndex = 0,
    sameColorCount = 1,
    followingColors: readonly MinionColor[] = [color],
): Vector3 {
    const COLOR_GROUP_GAP = 0.6;
    const STOPPING_DISTANCE = 0.1;
    const colors = [MinionColor.red, MinionColor.yellow, MinionColor.blue];
    const heldColorIndex = colors.indexOf(heldColor);
    const colorsStartingAtHeld = [
        ...colors.slice(heldColorIndex),
        ...colors.slice(0, heldColorIndex),
    ];
    const availableColors = new Set([heldColor, ...followingColors]);
    const formationColors = colorsStartingAtHeld.filter(availableColor =>
        availableColors.has(availableColor),
    );
    const formationIndex = Math.max(0, formationColors.indexOf(color));
    const distanceBehindPlayer = 0.45 + formationIndex * COLOR_GROUP_GAP;
    const slotGap = getMinionFormationSlotGap(sameColorCount);
    const slotOffset = getMinionFormationSlotOffset(sameColorIndex, sameColorCount, slotGap);
    const targetOffset = rotate2D(
        -distanceBehindPlayer + slotOffset.y,
        slotOffset.x,
        playerRotation,
    );
    const target = toVector2(playerPosition).add(targetOffset);
    const toTarget = target.subtract(toVector2(minionPosition));
    const distance = toTarget.length();
    if (distance <= STOPPING_DISTANCE || distance === 0) return Vector3.Zero();

    return toVector3(toTarget.normalize().scale(
        Math.min(speed * deltaSeconds, distance - STOPPING_DISTANCE),
    ));
}

/** Keep following Minions in a line from the player toward the cursor. */
export function calcMinionCursorFormationMoveVector(
    minionPosition: Vector3,
    playerPosition: Vector3,
    cursorDirection: Vector2,
    slotIndex: number,
    slotCount: number,
    speed: number,
    deltaSeconds: number,
): Vector3 {
    const STOPPING_DISTANCE = 0.1;
    const cursorDistance = cursorDirection.length();
    const direction = cursorDirection.lengthSquared() > 0
        ? cursorDirection.clone().normalize()
        : new Vector2(1, 0);
    const progress = slotCount <= 1 ? 1 : slotIndex / (slotCount - 1);
    const target = toVector2(playerPosition).add(direction.scale(cursorDistance * progress));
    const toTarget = target.subtract(toVector2(minionPosition));
    const distance = toTarget.length();
    if (distance <= STOPPING_DISTANCE || distance === 0) return Vector3.Zero();
    return toVector3(toTarget.normalize().scale(
        Math.min(speed * deltaSeconds, distance - STOPPING_DISTANCE),
    ));
}

/** Keep large color groups compact by adding columns before extending them farther behind. */
export function getMinionFormationSlotOffset(
    index: number,
    count: number,
    gap: number,
): { x: number; y: number } {
    const SAFE_COUNT = Math.max(1, count);
    const columns = Math.min(SAFE_COUNT, Math.max(3, Math.ceil(SAFE_COUNT / 3)));
    const rows = Math.ceil(SAFE_COUNT / columns);
    const row = Math.floor(index / columns);
    const column = index % columns;
    const columnsInRow = Math.min(columns, SAFE_COUNT - row * columns);

    return {
        x: (column - (columnsInRow - 1) / 2) * gap,
        y: (row - (rows - 1) / 2) * gap,
    };
}

/**
 * 整列時のMinion同士の間隔
 * 1匹 → BASE_SLOT_GAP
 * 64匹以上 → MIN_SLOT_GAP
 **/
export function getMinionFormationSlotGap(count: number): number {
    const BASE_SLOT_GAP = 0.24;
    const MIN_SLOT_GAP = 0.12;
    const GAP_REDUCTION_PER_DOUBLING = 0.02;

    return Math.max(
        MIN_SLOT_GAP,
        BASE_SLOT_GAP - GAP_REDUCTION_PER_DOUBLING * Math.log2(Math.max(1, count)),
    );
}

/** Move a Minion away from nearby enemies, with stronger steering at close range. */
export function calcEnemyAvoidanceMoveVector(
    minion: Entity,
    enemies: readonly Entity[],
    speed: number,
    deltaSeconds: number,
): Vector3 {
    const AVOIDANCE_MARGIN = 0.25;
    const minionPosition = toVector2(minion.position);
    const direction = new Vector2();

    for (const enemy of enemies) {
        const away = minionPosition.subtract(toVector2(enemy.position));
        const distance = away.length();
        const minimumDistance = (minion.size + enemy.size) / 2 + AVOIDANCE_MARGIN;
        if (distance >= minimumDistance) continue;

        if (distance === 0) {
            away.copyFrom(calcSeparationDirection(minion, enemy));
        }
        else {
            away.scaleInPlace(1 / distance);
        }
        direction.addInPlace(away.scale((minimumDistance - distance) / minimumDistance));
    }

    if (direction.lengthSquared() === 0) return Vector3.Zero();
    return toVector3(direction.normalize().scale(speed * deltaSeconds));
}

/** Minion を Carriable に近付け、指定した距離で止める移動ベクトルを計算 */
export function calcCarriableApproachMoveVector(
    minionPosition: Vector3,
    carriablePosition: Vector3,
    speed: number,
    deltaSeconds: number,
    stoppingDistance: number,
): Vector3 {
    const toTarget = toVector2(carriablePosition).subtract(toVector2(minionPosition));
    const distance = toTarget.length();
    if (distance <= stoppingDistance || distance === 0) {
        return Vector3.Zero();
    }
    return toVector3(toTarget.normalize().scale(
        Math.min(speed * deltaSeconds, distance - stoppingDistance),
    ));
}

/** Minion を Enemy に近付け、指定した距離で止める移動ベクトルを計算 */
export function calcEnemyApproachMoveVector(
    minionPosition: Vector3,
    enemyPosition: Vector3,
    speed: number,
    deltaSeconds: number,
    stoppingDistance: number,
): Vector3 {
    return calcCarriableApproachMoveVector(
        minionPosition, enemyPosition, speed, deltaSeconds, stoppingDistance,
    );
}

/**
 * 二つのエンティティ間で、衝突を回避するために使用する「分離方向」 (単位ベクトル) を計算
 */
export function calcSeparationDirection(self: Entity, entity: Entity): Vector2 {
    const lowId = Math.min(self.id, entity.id);
    const highId = Math.max(self.id, entity.id);
    const theta = hashInt32(lowId * 65537 + highId) / 0xffffffff * Math.PI * 2;
    const dir = new Vector2(Math.cos(theta), Math.sin(theta));
    return self.id === lowId ? dir : dir.scale(-1);
}
