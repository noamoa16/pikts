import { Vector3, type Engine } from "#vendor/babylon";
import { clamp } from "../core/math";
import { isMoveAction, type Action } from "../actions/action";
import type { Game } from "../game";
import { Minion } from "../objects/minion/minion";
import { MinionColor } from "../objects/minion/color";
import {
    getMinionFormationSlotGap,
    getMinionFormationSlotOffset,
} from "../objects/minion/movement/movement";
import { MinionState } from "../objects/minion/state";
import { RedMinion, YellowMinion, BlueMinion } from "../objects/minion/minions";
import { Player } from "../objects/player/player";
import { Dpad } from "../ui/dpad";
import { OnionWithdrawal } from "../ui/onionWithdrawal";

const DISBAND_COLOR_TARGET_BASE_DISTANCE = 0.6;
const DISBAND_COLOR_TARGET_DISTANCE_PER_DOUBLING = 0.2;
const DISBAND_COLOR_TARGET_MIN_DISTANCE = 1.25;
const DISBAND_COLOR_TARGET_MAX_DISTANCE = 1.8;

/** ゲーム共通のキーボード・D-pad入力とアクションを管理 */
export class GameInput {
    private readonly dpad: Dpad;
    private readonly onionWithdrawal: OnionWithdrawal;

    constructor(
        private readonly game: Game,
        private readonly player: Player,
        engine: Engine,
    ) {
        this.onionWithdrawal = new OnionWithdrawal(game, player);
        this.dpad = new Dpad(
            engine,
            (action, pressed) => this.handleAction(action, pressed),
            game.isDevelopment ? {
                onMakeAllMinionsFlowers: () => this.makeAllMinionsFlowers(),
                onGameSpeed2xChange: enabled => {
                    game.debugGameSpeed2x = enabled;
                },
                onWhistlePullBuriedChange: enabled => {
                    game.debugWhistlePullsBuriedMinions = enabled;
                },
                onAddMinions: () => this.addMinions(),
            } : undefined,
            context => game.gameHudDisplay.drawRecordingOverlay(context),
        );

        player.setKeyboardActionHandler((action, pressed) => {
            this.dpad.setKeyboardPressed(action, pressed);
            if (!isMoveAction(action)) this.handleAction(action, pressed);
        });

        const onResize = () => this.dpad.adjustLayout();
        window.addEventListener("resize", onResize);
        game.scene.onBeforeRenderObservable.add(() => {
            const nearOnion = this.onionWithdrawal.hasNearbyOnion();
            this.dpad.setHoldPrompt(player.hasNearbyBuriedMinion(), nearOnion);
            this.dpad.setWhistlePrompt(player.hasHoldingMinion);
        });
        game.scene.onDisposeObservable.add(() => {
            window.removeEventListener("resize", onResize);
            this.dpad.remove();
        });
    }

    private handleAction(action: Action, pressed: boolean): void {
        if (this.onionWithdrawal.handleAction(action, pressed)) return;
        if (isMoveAction(action)) {
            this.player.setVirtualInput(action, pressed);
            return;
        }

        switch (action) {
            case "whistle":
                if (pressed && this.player.hasHoldingMinion) this.player.trySwitchMinion();
                const whistleActive = pressed && !this.player.hasHoldingMinion;
                if (whistleActive && !this.player.whistle.active) {
                    // 音が鳴り続けてしまうので要修正
                    // this.game.playSoundEffect("whistle");
                }
                this.player.whistle.active = whistleActive;
                break;
            case "formation":
                this.player.formationActive = pressed;
                break;
            case "rotate":
                if (pressed) this.game.camera.startRotate(this.player.rotation.z);
                break;
            case "cameraAngle":
                if (pressed) this.game.camera.cycleAngle();
                break;
            case "cameraZoom":
                if (pressed) this.game.camera.cycleZoom();
                break;
            case "disband":
                if (pressed) {
                    this.disbandFollowingMinions();
                    this.game.playSoundEffect("disband");
                }
                break;
            case "hold":
                if (pressed) {
                    if (!this.onionWithdrawal.open()) this.player.handleHoldPressed();
                } else {
                    this.player.handleHoldReleased();
                }
                break;
            default:
                break;
        }
    }

    /** 隊列内の Minion を解散 */
    private disbandFollowingMinions(): void {
        const following = this.game.objects.filter((object): object is Minion =>
            object instanceof Minion && object.state === MinionState.following,
        );
        const averageByColor = new Map<MinionColor, { x: number; y: number; count: number }>();
        for (const minion of following) {
            const average = averageByColor.get(minion.minionColor) ?? { x: 0, y: 0, count: 0 };
            average.x += minion.groundingPosition.x;
            average.y += minion.groundingPosition.y;
            average.count++;
            averageByColor.set(minion.minionColor, average);
        }

        const targetsByColor = new Map<MinionColor, { x: number; y: number }>();
        for (const color of Minion.COLOR_ORDER) {
            const average = averageByColor.get(color);
            if (average) {
                targetsByColor.set(color, { x: average.x / average.count, y: average.y / average.count });
            }
        }
        separateDisbandTargets(targetsByColor, following.length);

        const minionsByColor = new Map<MinionColor, Minion[]>();
        for (const minion of following) {
            const group = minionsByColor.get(minion.minionColor) ?? [];
            group.push(minion);
            minionsByColor.set(minion.minionColor, group);
        }
        for (const group of minionsByColor.values()) {
            group.sort((a, b) => a.id - b.id);
        }
        for (const minion of following) {
            const target = targetsByColor.get(minion.minionColor)!;
            const group = minionsByColor.get(minion.minionColor)!;
            const slotIndex = group.indexOf(minion);
            const slotOffset = getMinionFormationSlotOffset(
                slotIndex,
                group.length,
                getMinionFormationSlotGap(group.length),
            );
            minion.becomeDisbanded(new Vector3(
                target.x + slotOffset.x,
                target.y + slotOffset.y,
                0,
            ));
        }
    }

    /** デバッグ専用： Minion を各色5匹ずつ Player 上部に出現させる */
    private addMinions(): void {
        const minionCount = this.game.objects.filter(object => object instanceof Minion).length;
        if (minionCount > 200) return;

        const spawnPosition = this.player.position.add(new Vector3(0, 0, 2));
        for (let i = 0; i < 5; i++) new RedMinion(this.game, spawnPosition.clone());
        for (let i = 0; i < 5; i++) new YellowMinion(this.game, spawnPosition.clone());
        for (let i = 0; i < 5; i++) new BlueMinion(this.game, spawnPosition.clone());
    }

    /** デバッグ専用： 地上にいる全ての Minion を花にする */
    private makeAllMinionsFlowers(): void {
        for (const object of this.game.objects) {
            if (object instanceof Minion) object.becomeFlower();
        }
    }
}

/** 色ごとの解散先が近すぎる場合、元の平均位置を保ちながら一定距離まで引き離す */
function separateDisbandTargets(
    targetsByColor: Map<MinionColor, { x: number; y: number }>,
    minionCount: number,
): void {
    const targets = [...targetsByColor.entries()];
    const minimumDistance = clamp(
        DISBAND_COLOR_TARGET_BASE_DISTANCE
            + DISBAND_COLOR_TARGET_DISTANCE_PER_DOUBLING * Math.log2(Math.max(1, minionCount)),
        DISBAND_COLOR_TARGET_MIN_DISTANCE,
        DISBAND_COLOR_TARGET_MAX_DISTANCE,
    );

    // Push nearby color averages apart while keeping their original averages as much as possible.
    for (let iteration = 0; iteration < 32; iteration++) {
        let moved = false;
        for (let firstIndex = 0; firstIndex < targets.length; firstIndex++) {
            const [firstColor, first] = targets[firstIndex];
            for (let secondIndex = firstIndex + 1; secondIndex < targets.length; secondIndex++) {
                const [secondColor, second] = targets[secondIndex];
                let dx = second.x - first.x;
                let dy = second.y - first.y;
                let distance = Math.hypot(dx, dy);
                if (distance >= minimumDistance) continue;

                let directionLength = distance;
                if (distance === 0) {
                    const colorPairIndex = Minion.COLOR_ORDER.indexOf(firstColor) * Minion.COLOR_ORDER.length
                        + Minion.COLOR_ORDER.indexOf(secondColor);
                    const angle = colorPairIndex * Math.PI / Minion.COLOR_ORDER.length;
                    dx = Math.cos(angle);
                    dy = Math.sin(angle);
                    directionLength = 1;
                }

                const pushDistance = (minimumDistance - distance) / 2;
                const pushX = dx / directionLength * pushDistance;
                const pushY = dy / directionLength * pushDistance;
                first.x -= pushX;
                first.y -= pushY;
                second.x += pushX;
                second.y += pushY;
                moved = true;
            }
        }
        if (!moved) break;
    }
}
