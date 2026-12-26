import { Vector3 } from "#vendor/babylon";
import { Shape } from "../../physics/figure";
import { Game } from "../../game";
import { Entity } from "../entity";
import { Player } from "../player/player";
import { MinionState } from "./state";
import { updateMinionState, type MinionStateUpdateActions } from "./state/updateState";
import { calcHeldPosition } from "./throwing/trajectory";
import { createMinionThrowLaunch } from "./throwing/launch";
import { MinionThrowLanding } from "./throwing/landing";
import { Random } from "../../core/random";
import { Carriable } from "../carriable/carriable";
import { Enemy } from "../enemy/enemy";
import { MinionColor, minionColorToColor3 } from "./color";
import { Plant, PlantState } from "./appearance/plant";
import { SeedMotion } from "./seed/seedMotion";
import { MinionAppearance } from "./appearance/appearance";
import { MinionRotation } from "./movement/rotation";
import { SoulEffect } from "../../effects/soulEffect";
import {
    separateFromNearbyCylinders,
    separateFromOverlappingEntities,
    separateFromOverlappingMinions,
} from "./movement/separation";
import { findBlockWallEscape, wasMovementBlocked } from "./movement/blockWallEscape";
import { Water } from "../water";
import { Nectar } from "../nectar";

export { MinionState } from "./state";

export abstract class Minion extends Entity {

    // 属性
    public static readonly FIRE_RESISTANT: boolean = false; // 炎耐性
    public static readonly BURNING_DURATION_SECONDS = 4.0;
    public static readonly WATER_RESISTANT: boolean = false; // 水耐性
    public static readonly DROWNING_DURATION_SECONDS = Minion.BURNING_DURATION_SECONDS;

    public static readonly COLOR_ORDER: readonly MinionColor[] = [
        MinionColor.red,
        MinionColor.yellow,
        MinionColor.blue,
    ];
    public static readonly FREE_SEARCH_DISTANCE = 0.75;
    public static readonly FREE_PICKUP_DISTANCE = 0.5;
    public static readonly FOLLOW_ENEMY_AVOIDANCE_DISTANCE = 0.75;
    public static readonly LEAF_MOVE_SPEED = 3;
    public static readonly FLOWER_MOVE_SPEED = 5;
    public static readonly LEAF_CARRYING_SPEED = 1;
    public static readonly FLOWER_CARRYING_SPEED = 2;
    private static readonly FLOWER_TRANSITION_MOVEMENT_LOCK_SECONDS = 0.5;

    protected static readonly _ATTACK_POWER: number = 1.0;
    private get attackPower(): number { return (this.constructor as typeof Minion)._ATTACK_POWER; }

    protected static readonly _MINION_COLOR: MinionColor = MinionColor.red;
    public get minionColor(){ return (this.constructor as typeof Minion)._MINION_COLOR; }
    private currentState: MinionState = MinionState.free;
    private burningElapsedSeconds = 0;
    private burningDirection = Vector3.Zero();
    private burningDirectionRemainingSeconds = 0;
    private drowningElapsedSeconds = 0;
    private drowningWhistleTarget: Vector3 | null = null;
    private drowningRotationBase: { x: number; y: number } | null = null;
    public get state(): MinionState { return this.currentState; }
    public get isMovementLocked(): boolean {
        return this.flowerTransitionMovementLockRemainingSeconds > 0;
    }
    public set state(state: MinionState) {
        const previousState = this.currentState;
        if (previousState !== MinionState.thrown && state === MinionState.thrown) {
            this.rotationEffects.beginThrow(this.rotation);
        }
        this.currentState = state;
        if (state === MinionState.burning && previousState !== MinionState.burning) {
            this.burningElapsedSeconds = 0;
            this.burningDirectionRemainingSeconds = 0;
        } else if (state !== MinionState.burning) {
            this.burningElapsedSeconds = 0;
            this.burningDirectionRemainingSeconds = 0;
        }
        if (state === MinionState.drowning && previousState !== MinionState.drowning) {
            this.drowningElapsedSeconds = 0;
            this.drowningRotationBase = { x: this.rotation.x, y: this.rotation.y };
        } else if (state !== MinionState.drowning && previousState === MinionState.drowning) {
            this.drowningElapsedSeconds = 0;
            this.drowningWhistleTarget = null;
            if (this.drowningRotationBase) {
                this.rotation.x = this.drowningRotationBase.x;
                this.rotation.y = this.drowningRotationBase.y;
            }
            this.drowningRotationBase = null;
        }
        if (previousState === MinionState.thrown && state !== MinionState.thrown) {
            this.rotationEffects.finishThrow(this.rotation);
        }
    }
    public follower: Player | null = null;
    public carried: Carriable | null = null;
    public attackTarget: Enemy | null = null;
    private attackElapsedSeconds = 0;
    private flowerTransitionMovementLockRemainingSeconds = 0;
    private readonly throwLanding = new MinionThrowLanding();
    private disbandTarget: Vector3 | null = null;
    private disbandRemainingSeconds = 0;
    private readonly seedMotion = new SeedMotion();
    private readonly appearance: MinionAppearance;
    private readonly rotationEffects = new MinionRotation();
    public get plantState(): PlantState { return this.appearance.plantState; }
    public get carryingSpeed(): number {
        return this.plantState === PlantState.flower
            ? Minion.FLOWER_CARRYING_SPEED
            : Minion.LEAF_CARRYING_SPEED;
    }

    /**
     * Minionの更新時アクション
     */
    private readonly stateUpdateActions: MinionStateUpdateActions = {
        moveFor: (direction, ignoredEntities, prioritizeMinionMovement) => {
            const ignored = prioritizeMinionMovement
                && (this.follower?.hasHoldingMinion || this.follower?.formationActive)
                ? [
                    ...(ignoredEntities ?? []),
                    ...this.game.objects.filter((object): object is Minion =>
                        object instanceof Minion && object !== this,
                    ),
                ]
                : ignoredEntities;
            this.moveFor(direction, { ignoredEntities: ignored });
        },
        getFollowingMinions: () => this.game.objects.filter((object): object is Minion =>
            object instanceof Minion
            && object.state === MinionState.following
            && object.follower === this.follower,
        ),
        separateFromOverlappingEntities: deltaSeconds => separateFromOverlappingEntities(
            this, this.game.objects, deltaSeconds,
        ),
        getNearbyCarriables: maxDistance => this.getNearbyCarriables(maxDistance),
        getNearbyEnemies: maxDistance => this.getNearbyEnemies(maxDistance),
        tryBecomeCarrying: carriable => this.tryBecomeCarrying(carriable),
        tryBecomeAttacking: enemy => this.tryBecomeAttacking(enemy),
        damageAttackTarget: () => this.damageAttackTarget(),
        stopAttacking: () => this.stopAttacking(),
        stopCarrying: () => this.stopCarrying(),
        stopSelfMovement: () => {
            this.velocity.x = 0;
            this.velocity.y = 0;
        },
        stopMovement: () => { this.velocity = Vector3.Zero(); },
        updateHeldPosition: () => this.updateHeldPosition(),
        isThrownLanded: () => this.velocity.z === 0 || this.velocity.z > this.prevVelocity.z,
        finishThrow: () => {
            console.log('Minion 着地', {
                id: this.id,
                position: this.position,
                velocity: this.velocity.clone(),
                prevVelocity: this.prevVelocity.clone(),
            });
            this.becomeFree();
        },
        setCollisionsEnabled: enabled => { this.checkCollisions = enabled; },
        updateBurning: deltaSeconds => this.updateBurning(deltaSeconds),
        updateDrowning: deltaSeconds => this.updateDrowning(deltaSeconds),
    };

    // 掴み/投げ
    protected static readonly _THROWN_MAX_HEIGHT: number = 2.25;
    private get thrownMaxHeight(){ return (this.constructor as typeof Minion)._THROWN_MAX_HEIGHT; }

    constructor(game: Game, position: Vector3) {
        super(game, "minion", Shape.Sphere, 0.125, position, { fall: true });
        this.mesh.isPickable = true;
        this.speed = Minion.LEAF_MOVE_SPEED;
        this.collisionEventsEnabled = true;

        // 葉っぱパーツ
        const plant = new Plant(this.scene, this);
        this.appearance = new MinionAppearance(this.mesh, plant, this.name, this.scene);
    }

    override update(deltaSeconds: number): void {
        this.throwLanding.beginUpdate();

        if (this.state === MinionState.eaten) {
            this.updateColor();
            this.updateFlowerTransitionMovementLock(deltaSeconds);
            return;
        }

        if (this.state === MinionState.seed || this.state === MinionState.buried) {
            if (this.state === MinionState.seed) {
                this.updateSeed(deltaSeconds);
            }
            this.updateColor();
            this.updateFlowerTransitionMovementLock(deltaSeconds);
            return;
        }

        const positionBeforePhysicsUpdate = this.position.clone();
        super.update(deltaSeconds);
        if (this.state === MinionState.thrown) {
            this.throwLanding.recordPhysicsUpdate(
                positionBeforePhysicsUpdate,
                this.position.clone(),
                this.prevVelocity.z < 0,
            );
        }
        const positionBeforeStateUpdate = this.position.clone();
        updateMinionState(this, deltaSeconds, this.stateUpdateActions);
        if ([
                MinionState.free,
                MinionState.following,
                MinionState.carrying,
                MinionState.attack,
            ].includes(this.state)) {
            separateFromNearbyCylinders(this, this.game.objects, deltaSeconds);
        }

        if (this.state === MinionState.thrown) {
            this.rotateWhileThrown(this.position.subtract(positionBeforePhysicsUpdate));
        }
        else if (this.state !== MinionState.held) {
            this.rotateToDirection(this.position.subtract(positionBeforeStateUpdate), deltaSeconds);
        }

        this.updateColor();
        this.updateFlowerTransitionMovementLock(deltaSeconds);
    }

    private updateFlowerTransitionMovementLock(deltaSeconds: number): void {
        this.flowerTransitionMovementLockRemainingSeconds = Math.max(
            0,
            this.flowerTransitionMovementLockRemainingSeconds - deltaSeconds,
        );
    }

    /** 炎に触れたとき、耐性がなければ燃焼状態にする */
    public becomeBurning(): void {
        if (this.fireResistant || this.state === MinionState.eaten) return;
        this.carried?.removeCarrier(this);
        this.follower = null;
        this.carried = null;
        this.attackTarget = null;
        this.clearDisbandMovement();
        this.state = MinionState.burning;
        this.velocity = Vector3.Zero();
    }

    /** 水に触れたとき、溺れ耐性がなければ溺れている状態にする */
    public becomeDrowning(): void {
        if (this.waterResistant || this.state === MinionState.eaten) return;
        this.carried?.removeCarrier(this);
        this.follower = null;
        this.carried = null;
        this.attackTarget = null;
        this.clearDisbandMovement();
        this.state = MinionState.drowning;
        this.velocity = Vector3.Zero();
    }

    /** 笛の範囲内にいる間だけ、溺れている Minion の移動目標を設定 */
    public setDrowningWhistleTarget(target: Vector3 | null): void {
        if (this.state === MinionState.drowning) {
            this.drowningWhistleTarget = target?.clone() ?? null;
        }
    }

    /** 溺れている間は半速で移動し、揺れながら一定時間後に死亡 */
    public updateDrowning(deltaSeconds: number): void {
        this.drowningElapsedSeconds += deltaSeconds;
        if (this.drowningElapsedSeconds >= Minion.DROWNING_DURATION_SECONDS) {
            this.die();
            return;
        }

        const rotationBase = this.drowningRotationBase;
        if (rotationBase) {
            const phase = this.game.time * 24;
            this.rotation.x = rotationBase.x + Math.sin(phase + this.id) * Math.PI / 4;
            this.rotation.y = rotationBase.y + Math.sin(phase * 1.37 + this.id * 2) * Math.PI / 4;
        }

        if (this.drowningWhistleTarget) {
            const direction = this.drowningWhistleTarget.subtract(this.position);
            direction.z = 0;
            if (direction.lengthSquared() === 0) return;
            direction.normalize().scaleInPlace(this.speed * deltaSeconds / 2);
            this.moveFor(direction);
        }
    }

    public get fireResistant(): boolean {
        return (this.constructor as typeof Minion).FIRE_RESISTANT;
    }

    public get waterResistant(): boolean {
        return (this.constructor as typeof Minion).WATER_RESISTANT;
    }

    /** 燃焼中は歩き回り、一定時間経過後に死亡 */
    public updateBurning(deltaSeconds: number): void {
        this.burningElapsedSeconds += deltaSeconds;
        if (this.burningElapsedSeconds >= Minion.BURNING_DURATION_SECONDS) {
            this.die();
            return;
        }

        this.burningDirectionRemainingSeconds -= deltaSeconds;
        if (this.burningDirectionRemainingSeconds <= 0) {
            const angle = Random.uniform(0, Math.PI * 2);
            this.burningDirection = new Vector3(Math.cos(angle), Math.sin(angle), 0);
            this.burningDirectionRemainingSeconds = Random.uniform(0.25, 0.75);
        }
        this.moveFor(this.burningDirection.scale(this.speed * deltaSeconds));
    }

    private updateColor(): void {
        this.appearance.update(this.minionColor, this.state);
    }

    /** Onion から花の状態で出現させる。 */
    public becomeFlower(): void {
        this.appearance.becomeFlower();
        this.speed = Minion.FLOWER_MOVE_SPEED;
    }

    /** Whether the most recent thrown update ended in a downward landing on an Enemy's top. */
    public wasThrownOntoTopOf(enemy: Enemy): boolean {
        return this.throwLanding.wasThrownOntoTopOf(enemy, this.size);
    }

    /** Onion から生まれた直後の軌道を設定する */
    public becomeSeed(startPoint: Vector3, endPoint: Vector3, radius: number): void {
        this.state = MinionState.seed;
        this.seedMotion.start(startPoint, endPoint, radius);
        this.velocity = Vector3.Zero();
        this.checkCollisions = false;
        this.groundingPosition = endPoint.clone();
        const rotation = this.seedMotion.initialRotation();
        this.rotation.x = rotation.x;
        this.rotation.y = rotation.y;
    }

    private updateSeed(deltaSeconds: number): void {
        const update = this.seedMotion.update(deltaSeconds);
        if (!update) {
            this.becomeBuried();
            return;
        }
        this.groundingPosition = update.position;
        this.rotation.x = update.rotationX;
        this.rotation.y = update.rotationY;
        this.velocity = Vector3.Zero();

        if (update.finished) this.becomeBuried();
    }

    private becomeBuried(): void {
        this.state = MinionState.buried;
        this.velocity = Vector3.Zero();
        this.checkCollisions = false;
        const buriedOriginZ = this.seedMotion.buriedOriginZ;
        if (buriedOriginZ !== null) this.position.z = buriedOriginZ;
    }

    public becomePickedFromBuried(player: Player): void {
        if (this.state !== MinionState.buried) return;
        this.carried = null;
        this.state = MinionState.following;
        this.follower = player;
        this.position.z += this.size * 3 / 2;
        this.velocity = new Vector3(0, 0, 3);
        this.checkCollisions = true;
    }

    public override moveFor(
        dir: Vector3,
        options: { ignoredEntities?: readonly Entity[]; strict?: boolean } = {}
    ): Vector3 {
        if (this.flowerTransitionMovementLockRemainingSeconds > 0) {
            return Vector3.Zero();
        }

        // 投げ状態のときはスロープに触れたときに移動を止めるようにする
        const actual = super.moveFor(dir, {
            ...options,
            strict: this.state == MinionState.thrown,
        });
        if (wasMovementBlocked(dir, actual, this.size)) {
            const escape = findBlockWallEscape(
                this.position,
                this.size,
                dir,
                this.game.objects,
                options.ignoredEntities,
            );
            if (escape) {
                if (escape.overlapping) {
                    // Collision movement cannot escape an existing overlap, so resolve it directly.
                    this.position.addInPlace(escape.displacement);
                } else {
                    super.moveFor(escape.displacement, options);
                }
            }
        }
        return actual;
    }

    override onCollisionEnter(entity: Entity): void {
        if (entity instanceof Nectar) {
            this.appearance.becomeFlower();
            this.speed = Minion.FLOWER_MOVE_SPEED;
            this.flowerTransitionMovementLockRemainingSeconds =
                Minion.FLOWER_TRANSITION_MOVEMENT_LOCK_SECONDS;
            this.velocity = Vector3.Zero();
            entity.consume();
            return;
        }
        if (entity instanceof Water) {
            this.becomeDrowning();
            return;
        }
        if(entity instanceof Player){
            if(this.state == MinionState.free){
                this.becomeFollowing(entity, 'プレイヤーと衝突');
            }
        }
    }

    override onCollisionExit(entity: Entity): void {
        if (entity instanceof Water && this.state === MinionState.drowning) {
            const touchingAnotherWater = this.game.objects.some(object =>
                object instanceof Water && object !== entity && this.figure.intersects(object.figure),
            );
            if (!touchingAnotherWater) this.becomeFree();
        }
    }

    public becomeFree(){
        this.state = MinionState.free;
        this.velocity = Vector3.Zero();
        this.checkCollisions = true;
        separateFromOverlappingMinions(this, this.game.objects);
    }

    /** Kochappy の捕食対象になる。捕食中は状態更新と衝突を停止する。 */
    public becomeEaten(): void {
        this.follower = null;
        this.carried = null;
        this.attackTarget = null;
        this.attackElapsedSeconds = 0;
        this.clearDisbandMovement();
        this.state = MinionState.eaten;
        this.velocity = Vector3.Zero();
        this.checkCollisions = false;
    }

    /** 捕食中の Minion を指定した接地位置へ移動する。 */
    public moveToEatenPosition(position: Vector3): void {
        if (this.state !== MinionState.eaten) return;
        this.groundingPosition = position.clone();
    }

    public die(): void {
        const deathPosition = this.position.clone();
        this.remove();
        new SoulEffect(this.game, deathPosition, {
            color: minionColorToColor3(this.minionColor),
            zScale: 2,
        });
    }

    public becomeDisbanded(target: Vector3): void {
        if (this.state !== MinionState.following) return;
        this.follower = null;
        this.state = MinionState.free;
        this.velocity = Vector3.Zero();
        this.disbandTarget = target.clone();
        this.disbandRemainingSeconds = 3;
        separateFromOverlappingMinions(this, this.game.objects);
    }

    /** Disband steering time remaining for free-state updates. */
    public takeDisbandMoveTime(deltaSeconds: number): number {
        if (!this.disbandTarget || this.disbandRemainingSeconds <= 0) {
            this.disbandTarget = null;
            return 0;
        }
        const moveTime = Math.min(deltaSeconds, this.disbandRemainingSeconds);
        this.disbandRemainingSeconds -= moveTime;
        if (this.disbandRemainingSeconds <= 0) this.disbandTarget = null;
        return moveTime;
    }

    public getDisbandTarget(): Vector3 | null {
        return this.disbandTarget;
    }

    public clearDisbandMovement(): void {
        this.disbandTarget = null;
        this.disbandRemainingSeconds = 0;
    }

    protected override isBlockedBy(entity: Entity): boolean {
        // 運搬中は物理的な移動を妨げない。炎などの接触イベントは別系統で処理する。
        if (this.state === MinionState.carrying) return false;

        // 花への変化中のMinionは、他のMinionの移動を遮らない
        if (entity instanceof Minion && entity.isMovementLocked) {
            return false;
        }
        // 溺れているMinionは、他のMinionの移動を遮らない
        if (entity instanceof Minion && entity.state === MinionState.drowning) {
            return false;
        }
        // 燃えているMinionは、他のMinionの移動を遮らない
        if (entity instanceof Minion && entity.state === MinionState.burning) {
            return false;
        }
        // 運搬中・溺れ中は他の運搬物、Minion、Playerを通り抜ける
        if(
            [
                MinionState.carrying,
                MinionState.drowning,
            ].includes(this.state)
            && (
                entity instanceof Carriable
                || entity instanceof Minion
                || entity instanceof Player
                || entity instanceof Enemy
            )
        ){
            return false;
        }
        // 投げ状態であれば、他のMinionを無視して移動する
        if(this.state === MinionState.thrown && entity instanceof Minion){
            return false;
        }
        return super.isBlockedBy(entity);
    }

    public becomeFollowing(player: Player, src?: string){
        if(this.state == MinionState.free || this.state == MinionState.carrying || this.state === MinionState.attack || this.state === MinionState.burning){
            this.carried = null;
            this.attackTarget = null;
            this.attackElapsedSeconds = 0;
            this.clearDisbandMovement();
            this.state = MinionState.following;
            this.follower = player;
            this.velocity = new Vector3(0, 0, 1);
        }
        console.log('Minion.becomeFollowing', {
            id: this.id,
            src,
            position: this.position.clone(),
        });
    }
    public becomeHeld(player: Player){
        this.state = MinionState.held;
        this.follower = player;
        console.log('Minion.becomeHeld', {
            id: this.id,
            beforePosition: this.position.clone(),
        });
    }
    public becomeFollowingFromHeld(player: Player): void {
        if (this.state !== MinionState.held) return;
        this.position = calcHeldPosition(player.position, player.rotation.z + Math.PI);
        this.state = MinionState.following;
        this.follower = player;
        this.velocity = new Vector3(0, 0, 1);
    }
    private updateHeldPosition(){
        if(!this.follower) return;
        this.position = calcHeldPosition(this.follower.position, this.follower.rotation.z);
    }

    /** 投擲中は水平移動に合わせて転がるように回転する */
    private rotateWhileThrown(displacement: Vector3): void {
        this.rotationEffects.updateThrown(this.rotation, displacement, this.size);
    }

    public tryBecomeCarrying(carriable: Carriable): boolean{
        if(this.state == MinionState.free && carriable.tryAddCarrier(this)){
            this.state = MinionState.carrying;
            this.carried = carriable;
            return true;
        }
        else{
            return false;
        }
    }

    public tryBecomeAttacking(enemy: Enemy): boolean {
        if (this.state !== MinionState.free || !enemy.isAlive) return false;
        this.attackTarget = enemy;
        this.attackElapsedSeconds = 0;
        this.state = MinionState.attack;
        return true;
    }

    private damageAttackTarget(): void {
        this.attackTarget?.damage(this.attackPower);
    }

    private stopAttacking(): void {
        this.attackTarget = null;
        this.attackElapsedSeconds = 0;
        this.becomeFree();
    }

    public updateAttack(deltaSeconds: number, damageAttackTarget: () => void): void {
        this.attackElapsedSeconds += deltaSeconds;
        while (
            this.attackElapsedSeconds >= 0.5
            && this.state === MinionState.attack
            && this.attackTarget?.isAlive
        ) {
            this.attackElapsedSeconds -= 0.5;
            damageAttackTarget();
        }
    }

    private stopCarrying(): void {
        const carriable = this.carried;
        this.carried = null;
        carriable?.removeCarrier(this);
        this.becomeFree();
    }

    /**
     * 近くの運搬物を探し、距離が近い順に返す
     * @param maxDistance - この距離以下の運搬物を探す
     */
    private getNearbyCarriables(maxDistance: number): Carriable[] {
        return this.getNearbyEntities(
            maxDistance,
            (object): object is Carriable =>
                object instanceof Carriable && object.canAcceptCarrier,
        );
    }

    private getNearbyEnemies(maxDistance: number): Enemy[] {
        return this.getNearbyEntities(
            maxDistance,
            (object): object is Enemy => object instanceof Enemy && object.isAlive,
        );
    }
    
    public becomeThrown(){
        this.state = MinionState.thrown;
        const player = this.follower;
        if(!player){
            throw new Error("Player should not be null");
        }
        const launch = createMinionThrowLaunch({
            player,
            minionId: this.id,
            minionSize: this.size,
            thrownMaxHeight: this.thrownMaxHeight,
            gravityZ: this.scene.gravity.z,
            entities: this.game.objects,
        });
        this.position = launch.position;
        this.velocity = launch.velocity.clone();
        console.log('Minion.becomeThrown', {
            id: this.id,
            velocity: launch.velocity,
            cursorVector: player.cursor.unrotatedPosition,
        });
        this.follower = null;
    }
}

/** Carriable の吸収から生成する、色を指定できる Minion */
export class SeedMinion extends Minion {
    constructor(game: Game, position: Vector3, private readonly seedColor: MinionColor) {
        super(game, position);
    }

    override get minionColor(): MinionColor {
        return this.seedColor;
    }
}
