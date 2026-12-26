import {
    Color3,
    StandardMaterial,
    Vector3,
} from "#vendor/babylon";
import { PlayerAction } from "../../actions/action";
import { rotate2D, toVector2, toVector3 } from "../../core/math";
import { Shape } from "../../physics/figure";
import { Game } from "../../game";
import { Color } from "../../rendering/color";
import { Entity } from "../entity";
import { Nose } from "./parts/nose";
import { Cursor } from "./parts/cursor";
import { Whistle } from "./parts/whistle";
import { Minion, MinionState } from "../minion/minion";
import { MinionColor } from "../minion/color";
import { PlayerInput } from "./input";
import type { Action } from "../../actions/action";

export class Player extends Entity {
    public static readonly SPEED = 4.0;
    public static readonly HOLDABLE_DISTANCE = 1.5;
    public static readonly MAX_HP = 20;
    private readonly input = new PlayerInput();

    private _hp = Player.MAX_HP;
    public get hp(): number { return this._hp; }
    public get maxHp(): number { return Player.MAX_HP; }

    public readonly cursor: Cursor;
    public readonly whistle: Whistle;
    public formationActive = false;

    private holdingMinion: Minion | null = null;
    private pickedBuriedMinionOnHoldPress = false;

    constructor(game: Game, position: Vector3) {
        super(game, "player", Shape.Sphere, 0.5, position, { fall: true });
        this.speed = Player.SPEED;
        this.collisionEventsEnabled = true;

        const material = new StandardMaterial(`${this.name}.material`, this.scene);
        material.backFaceCulling = false;
        Color.set(material, new Color3(0.95, 0.8, 0.7), {
            metallicity: 0.1,
            luminance: 0.3,
        });
        this.mesh.material = material;

        // 鼻パーツ
        new Nose(this.scene, this);

        // カーソル
        this.cursor = new Cursor(this.scene, this.game, this);

        // 笛
        this.whistle = new Whistle(this.game, this, this.cursor);

        // キー入力
        this.scene.onDisposeObservable.add(() => {
            this.input.dispose();
        });
    }

    override update(deltaSeconds: number): void {
        this.velocity.x = 0;
        this.velocity.y = 0;
        super.update(deltaSeconds);

        // 移動
        const movement = this.input.getMovement();
        const horizontalDisplacement =
            movement.equalsToFloats(0, 0)
                ? Vector3.Zero()
                : toVector3(rotate2D(movement, this.game.camera.rotation - Math.PI / 2))
                    .normalize()
                    .scale(this.speed * deltaSeconds);
        const positionBeforeHorizontalMove = this.position.clone();
        this.mesh.moveWithCollisions(horizontalDisplacement);
        const actualHorizontalDisplacement = this.position.subtract(positionBeforeHorizontalMove);
        if(deltaSeconds > 0){
            this.velocity.x = actualHorizontalDisplacement.x / deltaSeconds;
            this.velocity.y = actualHorizontalDisplacement.y / deltaSeconds;
        }

        this.rotateToDirection(horizontalDisplacement, deltaSeconds);

        this.cursor.update();
        this.cursor.moveFor(toVector2(horizontalDisplacement), deltaSeconds);
    }

    public getHoldableMinion(): Minion | null{
        let candidate: Minion | null = null;
        let minDistanceSq = Player.HOLDABLE_DISTANCE * Player.HOLDABLE_DISTANCE;
        for(const object of this.game.objects){
            if(!(object instanceof Minion)) continue;
            if(object.state !== MinionState.following) continue;
            const d = this.groundingPosition.subtract(object.groundingPosition);
            const distanceSq = d.x * d.x + d.y * d.y + 4 * 4 * d.z * d.z; // z座標は距離4倍で計上する
            // const distanceSq = Vector3.DistanceSquared(this.groundingPosition, object.groundingPosition);
            if(distanceSq <= minDistanceSq){
                minDistanceSq = distanceSq;
                candidate = object; 
            }
        }
        return candidate;
    }
    public get hasHoldingMinion(): boolean {
        return this.holdingMinion !== null;
    }

    public get heldMinionColor(): MinionColor | null {
        return this.holdingMinion?.minionColor ?? null;
    }

    public trySwitchMinion(): void {
        const heldMinion = this.holdingMinion;
        if (!heldMinion) return;

        const preferredColors = getPreferredSwitchColors(heldMinion.minionColor);
        const candidates = this.game.objects.filter((object): object is Minion =>
            object instanceof Minion
            && object.state === MinionState.following
            && Vector3.DistanceSquared(this.groundingPosition, object.groundingPosition)
                <= Player.HOLDABLE_DISTANCE * Player.HOLDABLE_DISTANCE,
        );

        for (const color of preferredColors) {
            const candidate = candidates
                .filter(minion => minion.minionColor === color)
                .sort((a, b) =>
                    Vector3.DistanceSquared(this.groundingPosition, a.groundingPosition)
                    - Vector3.DistanceSquared(this.groundingPosition, b.groundingPosition),
                )[0];
            if (!candidate) continue;

            candidate.becomeHeld(this);
            this.holdingMinion = candidate;
            heldMinion.becomeFollowingFromHeld(this);
            return;
        }
    }
    public tryHoldMinion(){
        if(this.holdingMinion) return;
        this.holdingMinion = this.getHoldableMinion();
        if(!this.holdingMinion) return;
        this.holdingMinion.becomeHeld(this);
    }
    public tryPickNearbyBuriedMinion(): boolean {
        const PICKUP_DISTANCE = 1;
        let candidate: Minion | null = null;
        let nearestDistanceSq = PICKUP_DISTANCE * PICKUP_DISTANCE;
        for (const object of this.game.objects) {
            if (!(object instanceof Minion) || object.state !== MinionState.buried) continue;
            const distanceSq = toVector2(this.position.subtract(object.position)).lengthSquared();
            if (distanceSq <= nearestDistanceSq) {
                nearestDistanceSq = distanceSq;
                candidate = object;
            }
        }
        if (!candidate) return false;
        candidate.becomePickedFromBuried(this);
        return true;
    }

    public handleHoldPressed(): void {
        this.pickedBuriedMinionOnHoldPress = this.tryPickNearbyBuriedMinion();
        if (!this.pickedBuriedMinionOnHoldPress) this.tryHoldMinion();
    }

    public handleHoldReleased(): void {
        if (this.pickedBuriedMinionOnHoldPress) {
            this.pickedBuriedMinionOnHoldPress = false;
            return;
        }
        this.tryReleaseMinion();
    }

    public hasNearbyBuriedMinion(): boolean {
        const PICKUP_DISTANCE = 0.5;
        return this.game.objects.some(object =>
            object instanceof Minion
            && object.state === MinionState.buried
            && toVector2(this.position.subtract(object.position)).lengthSquared() <= PICKUP_DISTANCE * PICKUP_DISTANCE,
        );
    }
    public tryReleaseMinion(){
        if(!this.holdingMinion) return;
        this.holdingMinion.becomeThrown();
        this.holdingMinion = null;
        this.game.playSoundEffect("minionThrow");
    }

    public setVirtualInput(action: PlayerAction, pressed: boolean): void {
        this.input.setVirtual(action, pressed);
    }

    public setKeyboardActionHandler(handler: (action: Action, pressed: boolean) => void): void {
        this.input.setActionHandler(handler);
    }

    public damage(amount: number): void {
        this._hp = Math.max(0, this._hp - amount);
    }

    public heal(amount: number): void {
        this._hp = Math.min(this.maxHp, this._hp + amount);
    }

    public removeEvents(){
        this.input.clearVirtualMovement();
        this.input.dispose();
    }
}

function getPreferredSwitchColors(currentColor: MinionColor): MinionColor[] {
    const colors = Minion.COLOR_ORDER;
    const currentIndex = colors.indexOf(currentColor);
    return [colors[(currentIndex + 1) % colors.length], colors[(currentIndex + 2) % colors.length]];
}
