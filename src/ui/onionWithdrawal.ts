import { Vector3 } from "#vendor/babylon";
import { Random } from "../core/random";
import type { Action } from "../actions/action";
import type { Game } from "../game";
import { Minion, MinionState } from "../objects/minion/minion";
import { MinionColor } from "../objects/minion/color";
import { PlantState } from "../objects/minion/appearance/plant";
import { RedMinion, YellowMinion, BlueMinion } from "../objects/minion/minions";
import { Onion } from "../objects/onion/onion";
import { Player } from "../objects/player/player";
import { OnionWithdrawDialog } from "./onionWithdrawDialog";

/** Onion 引き出し画面の入力、停止状態、Minion移動を管理 */
export class OnionWithdrawal {
    private dialog: OnionWithdrawDialog | null = null;
    private onion: Onion | null = null;
    private draftStored = 0;
    private draftFollowing = 0;
    private initialFollowing = 0;
    private suppressHoldRelease = false;
    private enterDown = false;
    private countRepeat: ReturnType<typeof setTimeout> | null = null;
    private countDirection: "up" | "down" | null = null;

    constructor(private readonly game: Game, private readonly player: Player) {
        window.addEventListener("keydown", this.onKeyDown, true);
        window.addEventListener("keyup", this.onKeyUp, true);
        game.scene.onDisposeObservable.add(() => {
            window.removeEventListener("keydown", this.onKeyDown, true);
            window.removeEventListener("keyup", this.onKeyUp, true);
            this.close(false);
        });
    }

    public get isOpen(): boolean { return this.dialog !== null; }

    public hasNearbyOnion(): boolean { return this.findNearbyOnion() !== null; }

    /** Opens the dialog when the player is within 0.5 units of an Onion. */
    public open(): boolean {
        const onion = this.findNearbyOnion();
        if (!onion) return false;
        const counts = this.game.onionMinionCounts.get(onion.minionColor)!;
        const stored = counts[PlantState.leaf] + counts[PlantState.flower];
        const following = this.getFollowing(onion.minionColor).length;
        const parent = this.game.scene.getEngine().getRenderingCanvas()?.parentElement;
        if (!(parent instanceof HTMLDivElement)) return false;

        this.onion = onion;
        this.draftStored = stored;
        this.draftFollowing = following;
        this.initialFollowing = following;
        this.dialog = new OnionWithdrawDialog(
            onion.minionColor,
            stored,
            following,
            (nextStored, nextFollowing) => {
                this.draftStored = nextStored;
                this.draftFollowing = nextFollowing;
            },
            (direction, pressed) => {
                if (pressed) this.startCountRepeat(direction);
                else this.stopCountRepeat(direction);
            },
        );
        parent.append(this.dialog.element);
        this.game.paused = true;
        this.suppressHoldRelease = true;
        return true;
    }

    /** Consumes actions while the dialog is open, plus the release paired with opening it. */
    public handleAction(action: Action, pressed: boolean): boolean {
        if (action === "hold" && !pressed && this.suppressHoldRelease) {
            this.suppressHoldRelease = false;
            return true;
        }
        if (!this.dialog) return false;
        if (action === "up" || action === "down") {
            if (pressed) this.startCountRepeat(action);
            else this.stopCountRepeat(action);
        }
        if (action === "hold" && pressed) {
            this.suppressHoldRelease = true;
            this.close(true);
        }
        return true;
    }

    private readonly onKeyDown = (event: KeyboardEvent): void => {
        if (!this.dialog) {
            // Track the Enter key that opens the dialog so key repeat cannot also confirm it.
            if (event.code === "Enter" && !event.repeat && this.hasNearbyOnion()) {
                this.enterDown = true;
            }
            return;
        }
        if (event.code === "KeyW" || event.code === "KeyS") {
            event.preventDefault();
            event.stopImmediatePropagation();
            if (!event.repeat) this.startCountRepeat(event.code === "KeyW" ? "up" : "down");
            return;
        }
        if (event.code === "Escape") {
            event.preventDefault();
            event.stopImmediatePropagation();
            this.close(false);
            return;
        }
        if (event.code === "Enter") {
            if (this.enterDown) {
                event.preventDefault();
                event.stopImmediatePropagation();
            } else {
                this.enterDown = true;
            }
        }
    };

    private readonly onKeyUp = (event: KeyboardEvent): void => {
        if (event.code === "KeyW" || event.code === "KeyS") {
            if (this.dialog) {
                event.preventDefault();
                event.stopImmediatePropagation();
            }
            this.stopCountRepeat(event.code === "KeyW" ? "up" : "down");
            return;
        }
        if (event.code !== "Enter" || !this.enterDown) return;
        this.enterDown = false;
        this.suppressHoldRelease = false;
        event.preventDefault();
        event.stopImmediatePropagation();
    };

    private findNearbyOnion(): Onion | null {
        const position = this.player.groundingPosition;
        return this.game.onions
            .filter(onion => {
                const dx = position.x - onion.groundingPosition.x;
                const dy = position.y - onion.groundingPosition.y;
                return dx * dx + dy * dy <= 0.25;
            })
            .sort((a, b) => horizontalDistanceSquared(a, position) - horizontalDistanceSquared(b, position))[0]
            ?? null;
    }

    /** 上下入力に応じて、保管数と連れ歩き数の仮設定を1匹分ずつ変更 */
    private moveCount(direction: "up" | "down"): void {
        if (!this.dialog) return;
        if (direction === "up" && this.draftFollowing > 0) {
            this.dialog.setValues(this.draftStored + 1, this.draftFollowing - 1);
        } else if (direction === "down" && this.draftStored > 0) {
            this.dialog.setValues(this.draftStored - 1, this.draftFollowing + 1);
        }
    }

    /** 押した瞬間に1匹変更し、押し続けている間は高速で繰り返す */
    private startCountRepeat(direction: "up" | "down"): void {
        if (!this.dialog || this.countDirection === direction) return;
        this.stopCountRepeat();
        this.countDirection = direction;
        this.moveCount(direction);
        this.countRepeat = setTimeout(() => this.repeatCount(direction), 100);
    }

    private repeatCount(direction: "up" | "down"): void {
        if (!this.dialog || this.countDirection !== direction) return;
        this.moveCount(direction);
        this.countRepeat = setTimeout(() => this.repeatCount(direction), 50);
    }

    private stopCountRepeat(direction?: "up" | "down"): void {
        if (direction && this.countDirection !== direction) return;
        if (this.countRepeat !== null) clearTimeout(this.countRepeat);
        this.countRepeat = null;
        this.countDirection = null;
    }

    /** ダイアログを閉じ、確定時はMinion数の変更を反映してゲームを再開 */
    private close(commit: boolean): void {
        const dialog = this.dialog;
        const onion = this.onion;
        if (!dialog || !onion) return;
        this.stopCountRepeat();
        if (commit) this.applyChanges(onion);
        dialog.remove();
        this.dialog = null;
        this.onion = null;
        this.game.paused = false;
    }

    private applyChanges(onion: Onion): void {
        const difference = this.draftFollowing - this.initialFollowing;
        const counts = this.game.onionMinionCounts.get(onion.minionColor)!;
        if (difference > 0) {
            let remaining = difference;
            for (const plantState of [PlantState.flower, PlantState.leaf]) {
                const amount = Math.min(remaining, counts[plantState]);
                for (let i = 0; i < amount; i++) {
                    const theta = Random.uniform(0, Math.PI * 2);
                    const radius = 0.5;
                    const spawnPosition = onion.basePosition.add(new Vector3(
                        radius * Math.cos(theta),
                        radius * Math.sin(theta),
                        0,
                    ));
                    const minion = createMinion(this.game, onion.minionColor, spawnPosition);
                    if (plantState === PlantState.flower) minion.becomeFlower();
                    minion.becomeFollowing(this.player, "Onionから引き出し");
                }
                counts[plantState] -= amount;
                remaining -= amount;
            }
            return;
        }
        if (difference >= 0) return;
        const returning = this.getFollowing(onion.minionColor)
            .sort((a, b) => horizontalDistanceSquared(a, onion.groundingPosition)
                - horizontalDistanceSquared(b, onion.groundingPosition))
            .slice(0, -difference);
        for (const minion of returning) {
            counts[minion.plantState]++;
            minion.remove();
        }
    }

    /** 特定色の隊列内の Minion を取得 */
    private getFollowing(color: MinionColor): Minion[] {
        return this.game.objects.filter((object): object is Minion =>
            object instanceof Minion
            && object.state === MinionState.following
            && object.minionColor === color,
        );
    }
}

function createMinion(game: Game, color: MinionColor, position: Vector3): Minion {
    switch (color) {
        case MinionColor.red: return new RedMinion(game, position);
        case MinionColor.yellow: return new YellowMinion(game, position);
        case MinionColor.blue: return new BlueMinion(game, position);
    }
}

function horizontalDistanceSquared(entity: { groundingPosition: Vector3 }, position: Vector3): number {
    const dx = entity.groundingPosition.x - position.x;
    const dy = entity.groundingPosition.y - position.y;
    return dx * dx + dy * dy;
}
