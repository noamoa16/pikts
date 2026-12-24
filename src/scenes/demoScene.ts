import {
    type Engine,
    Scene,
    Vector3,
} from "#vendor/babylon";
import { Block } from "../objects/block";
import { Player } from "../objects/player/player";
import { GrassFloor } from "../objects/grassFloor";
import { BoundaryWall } from "../objects/boundaryWall";
import { Game } from "../game";
import { RedMinion, YellowMinion, BlueMinion } from "../objects/minion/minions";
import { RedOnion, YellowOnion, BlueOnion } from "../objects/onion/onions";
import { Slope } from "../objects/slope";
import { Dir4 } from "../physics/figure";
import {
    RedPellet1,
    RedPellet5,
    YellowPellet1,
    YellowPellet5,
    BluePellet1,
    BluePellet5,
    RedPellet10,
    YellowPellet10,
    BluePellet10,
    RedPellet20,
    YellowPellet20,
    BluePellet20,
} from "../objects/carriable/pellets";
import {
    BlueRedPelletPlant1,
    RandomPelletPlant1,
    RedPelletPlant1,
    YellowRedPelletPlant1,
} from "../objects/enemy/pelletPlant/pelletPlants";
import { Kochappy } from "../objects/enemy/kochappy";
import { Flame } from "../objects/flame";
import { Water } from "../objects/water";
import { Nectar } from "../objects/nectar";
import { MinionColor } from "../objects/minion/color";
import { PlantState } from "../objects/minion/appearance/plant";
import { SpaceShip } from "../objects/spaceShip";
import { Bridge } from "../objects/bridge";

// let shadowGen: ShadowGenerator;

export function createDemoScene(engine: Engine): Scene {
    const game = new Game(engine);
    const PLAY_AREA = 10;
    new GrassFloor(game, new Vector3(-PLAY_AREA, 0, 0), PLAY_AREA);
    new GrassFloor(game, new Vector3(0, 0, 0), PLAY_AREA);
    new BoundaryWall(game, new Vector3(0, PLAY_AREA, 0), PLAY_AREA, game.isDevelopment);
    new BoundaryWall(game, new Vector3(0, -PLAY_AREA, 0), PLAY_AREA, game.isDevelopment);
    new BoundaryWall(game, new Vector3(PLAY_AREA, 0, 0), PLAY_AREA, game.isDevelopment);

    // オブジェクト生成
    new Player(game, new Vector3(0, 0, 0));
    new SpaceShip(game, new Vector3(-6, 3, 0));
    new Block(game, new Vector3(3, 1, 0));
    new Slope(game, new Vector3(-2, -3, 0), 1, Dir4.Right);
    new Block(game, new Vector3(-0.5, -3, 0));
    new Bridge(game, new Vector3(-10, -3, 0), Dir4.Left);
    new Slope(game, new Vector3(2.5, -3, 0), 1, Dir4.Right);
    for(let i = -2; i <= -0.5; i += 0.2) new RedMinion(game, new Vector3(i, 0, 0));
    for(let i = -2; i <= -0.5; i += 0.2) new YellowMinion(game, new Vector3(i, 0.5, 0));
    for(let i = -2; i <= -0.5; i += 0.2) new BlueMinion(game, new Vector3(i, 1, 0));
    new RedOnion(game, new Vector3(-3, 3, 0));
    new YellowOnion(game, new Vector3(-1, 3, 0));
    new BlueOnion(game, new Vector3(1, 3, 0));
    for (const color of [MinionColor.red, MinionColor.yellow, MinionColor.blue]) {
        game.setInitialOnionMinionCount(color, PlantState.leaf, 10);
    }
    new RedPellet5(game, new Vector3(-3, 1, 0));
    new YellowPellet1(game, new Vector3(3, 1, 1));
    new YellowPellet5(game, new Vector3(1, -2, 0));
    new BluePellet1(game, new Vector3(3, 0, 1));

    new RedPelletPlant1(game, new Vector3(-11, -3, 0));
    new YellowRedPelletPlant1(game, new Vector3(-11.75, -3, 0));
    new BlueRedPelletPlant1(game, new Vector3(-12.5, -3, 0));
    new RandomPelletPlant1(game, new Vector3(-13.25, -3, 0));
    new Kochappy(game, new Vector3(4, 3, 0));
    new Flame(game, new Vector3(-10, -2, 0));
    new Water(game, new Vector3(-8, -2, 0));
    new Nectar(game, new Vector3(3.75, -1.75, 0));
    new Nectar(game, new Vector3(4, -2, 0));

    new Block(game, new Vector3(-6, -1, 0));
    new RedPellet1(game, new Vector3(-6, -1, 1));
    new BluePellet5(game, new Vector3(-6, -4, 0));

    new RedPellet10(game, new Vector3(-9, 0, 0));
    new YellowPellet10(game, new Vector3(-11, 0, 0));
    new BluePellet10(game, new Vector3(-13, 0, 0));
    new RedPellet20(game, new Vector3(-9, 3, 0));
    new YellowPellet20(game, new Vector3(-11, 3, 0));
    new BluePellet20(game, new Vector3(-13, 3, 0));

    game.start();

    return game.scene;
}
