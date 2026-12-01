import { Vector3 } from "#vendor/babylon";
import { Random } from "../../../core/random";
import { Cursor } from "../../player/parts/cursor";
import { Player } from "../../player/player";
import type { Entity } from "../../entity";
import {
    calcThrownInitialVelocity,
    calcThrownSafeInitialPosition,
    canMinionSpawnAt,
} from "./trajectory";

const MAX_THROW_ANGLE = Math.PI / 128;

export type MinionThrowLaunch = {
    position: Vector3;
    velocity: Vector3;
};

/** プレイヤーの状態から Minion の投擲位置と初速を計算する。 */
export function createMinionThrowLaunch(options: {
    player: Player;
    minionId: number;
    minionSize: number;
    thrownMaxHeight: number;
    gravityZ: number;
    entities: readonly Entity[];
}): MinionThrowLaunch {
    const { player, minionId, minionSize, thrownMaxHeight, gravityZ, entities } = options;
    const cursorPosition = player.cursor.unrotatedPosition;
    const position = calcThrownSafeInitialPosition({
        playerPosition: player.position,
        playerRotation: player.rotation.z,
        cursorPosition,
        playerSpeed: Player.SPEED,
        gravityZ,
        thrownMaxHeight,
        minionSize,
        cursorDistance: Cursor.CURSOR_DISTANCE,
        canSpawnAt: candidate => canMinionSpawnAt(candidate, minionId, minionSize, entities),
    });
    const deltaAngle = Random.uniform(-MAX_THROW_ANGLE, MAX_THROW_ANGLE);
    const velocity = calcThrownInitialVelocity(
        cursorPosition,
        player.velocity,
        Player.SPEED,
        gravityZ,
        thrownMaxHeight,
        deltaAngle,
    );
    return { position, velocity };
}
