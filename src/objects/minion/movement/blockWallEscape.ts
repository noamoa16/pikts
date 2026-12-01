import { Vector3 } from "#vendor/babylon";
import type { Entity } from "../../entity";
import { Block } from "../../block";

const BLOCK_WALL_NUDGE = 0.01;
const BLOCK_WALL_CONTACT_TOLERANCE = 0.02;

export type BlockWallEscape = {
    displacement: Vector3;
    overlapping: boolean;
};

/** 衝突判定によって要求した水平方向の移動が大きく妨げられたかを判定 */
export function wasMovementBlocked(
    requested: Vector3,
    actual: Vector3,
    minionSize: number,
): boolean {
    const requestedLength = Math.hypot(requested.x, requested.y);
    if (requestedLength <= Number.EPSILON) return false;
    const actualAlongRequest = (actual.x * requested.x + actual.y * requested.y) / requestedLength;
    return actualAlongRequest < requestedLength - minionSize * 0.05;
}

/** Minion が近くの Block から抜け出す、または壁に沿って移動するための変位を求める */
export function findBlockWallEscape(
    position: Vector3,
    minionSize: number,
    requested: Vector3,
    entities: readonly Entity[],
    ignoredEntities: readonly Entity[] = [],
): BlockWallEscape | null {
    const radius = minionSize / 2;
    for (const entity of entities) {
        if (!(entity instanceof Block) || !entity.checkCollisions || ignoredEntities.includes(entity)) {
            continue;
        }
        const half = entity.size / 2;
        const dx = position.x - entity.position.x;
        const dy = position.y - entity.position.y;
        if (Math.abs(position.z - entity.position.z) >= radius + half) continue;

        let awayX = 0;
        let awayY = 0;
        let penetration: number;
        const outsideX = Math.abs(dx) > half;
        const outsideY = Math.abs(dy) > half;
        if (!outsideX && !outsideY) {
            // 中心が Block の範囲内にある場合は、最も近い辺から抜け出す
            const clearX = half - Math.abs(dx);
            const clearY = half - Math.abs(dy);
            if (clearX <= clearY) {
                awayX = dx === 0 ? -Math.sign(requested.x || 1) : Math.sign(dx);
                penetration = clearX + radius;
            } else {
                awayY = dy === 0 ? -Math.sign(requested.y || 1) : Math.sign(dy);
                penetration = clearY + radius;
            }
        } else {
            const closestX = Math.max(-half, Math.min(half, dx));
            const closestY = Math.max(-half, Math.min(half, dy));
            awayX = dx - closestX;
            awayY = dy - closestY;
            const distance = Math.hypot(awayX, awayY);
            if (distance <= Number.EPSILON) continue;
            penetration = radius - distance;
            awayX /= distance;
            awayY /= distance;
        }

        const overlapping = penetration >= 0;
        if (!overlapping) {
            const gap = -penetration;
            if (gap > BLOCK_WALL_CONTACT_TOLERANCE) continue;
            if (requested.x * awayX + requested.y * awayY >= 0) continue;
        }
        const distance = overlapping
            ? penetration + BLOCK_WALL_NUDGE
            : BLOCK_WALL_NUDGE;
        return {
            displacement: new Vector3(awayX * distance, awayY * distance, 0),
            overlapping,
        };
    }
    return null;
}
