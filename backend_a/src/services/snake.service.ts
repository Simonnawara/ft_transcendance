/**
 * Snake Service - Manages Snake game matches and game state
 * Handles match creation, game logic, and database persistence of game results
 * Works with GameGateway for real-time gameplay via WebSockets
 */

import { Repository } from 'typeorm';
import { Match } from '../models/match.entity';
import { User } from '../models/user.entity';
import { AppDataSource } from '../utils/database';

export interface SnakePosition {
  x: number;
  y: number;
}

export interface SnakeGameState {
  snake: {
    body: SnakePosition[];
    direction: 'up' | 'down' | 'left' | 'right';
    nextDirection: 'up' | 'down' | 'left' | 'right';
  };
  food: SnakePosition;
  score: number;
  status: 'waiting' | 'playing' | 'finished' | 'paused';
  grid: {
    width: number;
    height: number;
  };
  speed: number;
  gameStartTime?: number;
}

export interface MultiplayerSnakeGameState {
  players: {
    player1: {
      snake: {
        body: SnakePosition[];
        direction: 'up' | 'down' | 'left' | 'right';
        nextDirection: 'up' | 'down' | 'left' | 'right';
      };
      score: number;
      name: string;
      ready: boolean;
      alive: boolean;
    };
    player2: {
      snake: {
        body: SnakePosition[];
        direction: 'up' | 'down' | 'left' | 'right';
        nextDirection: 'up' | 'down' | 'left' | 'right';
      };
      score: number;
      name: string;
      ready: boolean;
      alive: boolean;
    };
  };
  food: SnakePosition[];
  status: 'waiting' | 'playing' | 'finished' | 'paused' | 'countdown';
  grid: {
    width: number;
    height: number;
  };
  speed: number;
  gameStartTime?: number;
  winner?: 'player1' | 'player2' | null;
  countdown?: number;
}

export class SnakeService {
  private matchRepo: Repository<Match>;
  private userRepo: Repository<User>;

  // Grid configuration
  private readonly GRID_WIDTH = 25;
  private readonly GRID_HEIGHT = 25;
  private readonly INITIAL_SPEED = 150; // milliseconds per move
  private readonly SPEED_INCREMENT = 5; // decrease by 5ms per food eaten
  private readonly MIN_SPEED = 50; // minimum speed (fastest)

  constructor() {
    this.matchRepo = AppDataSource.getRepository(Match);
    this.userRepo = AppDataSource.getRepository(User);
  }

  /**
   * Creates initial game state for a new Snake game
   * @returns Initial snake game state
   */
  createInitialGameState(): SnakeGameState {
    const centerX = Math.floor(this.GRID_WIDTH / 2);
    const centerY = Math.floor(this.GRID_HEIGHT / 2);

    return {
      snake: {
        body: [
          { x: centerX, y: centerY },
          { x: centerX - 1, y: centerY },
          { x: centerX - 2, y: centerY },
        ],
        direction: 'right',
        nextDirection: 'right',
      },
      food: this.generateFood([
        { x: centerX, y: centerY },
        { x: centerX - 1, y: centerY },
        { x: centerX - 2, y: centerY },
      ]),
      score: 0,
      status: 'waiting',
      grid: {
        width: this.GRID_WIDTH,
        height: this.GRID_HEIGHT,
      },
      speed: this.INITIAL_SPEED,
    };
  }

  /**
   * Generates random food position that doesn't overlap with snake
   * @param snakeBody - Current snake body positions
   * @returns Food position
   */
  generateFood(snakeBody: SnakePosition[]): SnakePosition {
    let food: SnakePosition;
    let isValidPosition = false;

    while (!isValidPosition) {
      food = {
        x: Math.floor(Math.random() * this.GRID_WIDTH),
        y: Math.floor(Math.random() * this.GRID_HEIGHT),
      };

      isValidPosition = !snakeBody.some(
        (segment) => segment.x === food.x && segment.y === food.y
      );
    }

    return food!;
  }

  /**
   * Updates snake direction based on player input
   * Prevents 180-degree turns
   * @param gameState - Current game state
   * @param direction - New direction from player
   */
  updateDirection(gameState: SnakeGameState, direction: 'up' | 'down' | 'left' | 'right') {
    const opposites: Record<string, string> = {
      up: 'down',
      down: 'up',
      left: 'right',
      right: 'left',
    };

    // Prevent 180-degree turns
    if (opposites[direction] !== gameState.snake.direction) {
      gameState.snake.nextDirection = direction;
    }
  }

  /**
   * Moves snake one step and checks for collisions/food
   * @param gameState - Current game state
   * @returns Updated game state with collision/food status
   */
  moveSnake(gameState: SnakeGameState): {
    gameState: SnakeGameState;
    collision: boolean;
    ateFood: boolean;
  } {
    const snake = gameState.snake;

    // Update direction to next direction (handles buffered input)
    snake.direction = snake.nextDirection;

    const head = snake.body[0];
    let newHead: SnakePosition;

    // Calculate new head position
    switch (snake.direction) {
      case 'up':
        newHead = { x: head.x, y: head.y - 1 };
        break;
      case 'down':
        newHead = { x: head.x, y: head.y + 1 };
        break;
      case 'left':
        newHead = { x: head.x - 1, y: head.y };
        break;
      case 'right':
        newHead = { x: head.x + 1, y: head.y };
        break;
    }

    // Wrap around borders instead of collision
    if (newHead.x < 0) {
      newHead.x = gameState.grid.width - 1;
    } else if (newHead.x >= gameState.grid.width) {
      newHead.x = 0;
    }
    if (newHead.y < 0) {
      newHead.y = gameState.grid.height - 1;
    } else if (newHead.y >= gameState.grid.height) {
      newHead.y = 0;
    }

    // Check self collision
    if (snake.body.some((segment) => segment.x === newHead.x && segment.y === newHead.y)) {
      return { gameState, collision: true, ateFood: false };
    }

    // Add new head
    snake.body.unshift(newHead);

    // Check food collision
    let ateFood = false;
    if (newHead.x === gameState.food.x && newHead.y === gameState.food.y) {
      ateFood = true;
      gameState.score += 10;
      gameState.food = this.generateFood(snake.body);

      // Increase speed (decrease interval)
      gameState.speed = Math.max(
        this.MIN_SPEED,
        gameState.speed - this.SPEED_INCREMENT
      );
    } else {
      // Remove tail if no food eaten
      snake.body.pop();
    }

    return { gameState, collision: false, ateFood };
  }

  /**
   * Creates a new Snake match record in database
   * @param userId - Player user ID
   * @param gameId - Unique game identifier
   * @returns Created match entity
   */
  async createSnakeMatch(userId: number, gameId: string): Promise<Match> {
    const match = this.matchRepo.create({
      player1: { id: userId },
      player2: null, // Snake is single player
      status: 'pending',
      gameType: 'snake',
      gameId: gameId,
    });
    return this.matchRepo.save(match);
  }

  /**
   * Finishes a Snake match and saves final score
   * @param gameId - Game identifier
   * @param score - Final score
   * @param duration - Game duration in seconds
   * @returns Updated match entity
   */
  async finishSnakeMatch(gameId: string, score: number, duration: number): Promise<Match> {
    const match = await this.matchRepo.findOne({
      where: { gameId },
      relations: ['player1'],
    });

    if (!match) {
      throw new Error(`Snake match with gameId ${gameId} not found`);
    }

    if (match.status === 'finished') {
      throw new Error('Match already finished');
    }

    match.player1Score = score;
    match.player2Score = 0;
    match.duration = duration;
    match.status = 'finished';
    match.finishedAt = new Date();
    match.winner = match.player1; // Player always "wins" in Snake

    const saved = await this.matchRepo.save(match);

    // Update user total score
    if (match.player1) {
      const user = await this.userRepo.findOne({ where: { id: match.player1.id } });
      if (user) {
        user.totalScore = (user.totalScore || 0) + score;
        await this.userRepo.save(user);
      }
    }

    return saved;
  }

  /**
   * Finds a Snake match by game ID
   * @param gameId - Game identifier
   * @returns Match entity or null
   */
  async findMatchByGameId(gameId: string): Promise<Match | null> {
    return this.matchRepo.findOne({
      where: { gameId, gameType: 'snake' },
      relations: ['player1'],
    });
  }

  /**
   * Gets user's Snake game statistics
   * @param userId - User ID
   * @returns Snake game stats
   */
  async getUserSnakeStats(userId: number) {
    const matches = await this.matchRepo.find({
      where: {
        player1: { id: userId },
        gameType: 'snake',
        status: 'finished',
      },
      order: {
        player1Score: 'DESC',
      },
    });

    const highScore = matches.length > 0 ? matches[0].player1Score : 0;
    const gamesPlayed = matches.length;
    const totalScore = matches.reduce((sum, match) => sum + match.player1Score, 0);
    const averageScore = gamesPlayed > 0 ? Math.round(totalScore / gamesPlayed) : 0;

    return {
      highScore,
      gamesPlayed,
      totalScore,
      averageScore,
    };
  }

  /**
   * Creates initial game state for multiplayer snake
   * Both snakes start on opposite sides of the grid
   * @param player1Name - Player 1 username
   * @param player2Name - Player 2 username
   * @returns Initial multiplayer snake game state
   */
  createMultiplayerGameState(player1Name: string, player2Name: string): MultiplayerSnakeGameState {
    const centerY = Math.floor(this.GRID_HEIGHT / 2);
    const leftX = Math.floor(this.GRID_WIDTH / 4);
    const rightX = Math.floor((this.GRID_WIDTH * 3) / 4);

    // Player 1 starts on the left, facing right
    const player1Snake = [
      { x: leftX, y: centerY },
      { x: leftX - 1, y: centerY },
      { x: leftX - 2, y: centerY },
    ];

    // Player 2 starts on the right, facing left
    const player2Snake = [
      { x: rightX, y: centerY },
      { x: rightX + 1, y: centerY },
      { x: rightX + 2, y: centerY },
    ];

    const allSnakeParts = [...player1Snake, ...player2Snake];

    return {
      players: {
        player1: {
          snake: {
            body: player1Snake,
            direction: 'right',
            nextDirection: 'right',
          },
          score: 0,
          name: player1Name,
          ready: false,
          alive: true,
        },
        player2: {
          snake: {
            body: player2Snake,
            direction: 'left',
            nextDirection: 'left',
          },
          score: 0,
          name: player2Name,
          ready: false,
          alive: true,
        },
      },
      food: [
        this.generateFood(allSnakeParts),
        this.generateFood(allSnakeParts),
      ],
      status: 'waiting',
      grid: {
        width: this.GRID_WIDTH,
        height: this.GRID_HEIGHT,
      },
      speed: this.INITIAL_SPEED,
      winner: null,
    };
  }

  /**
   * Updates snake direction for a specific player in multiplayer
   */
  updateMultiplayerDirection(
    gameState: MultiplayerSnakeGameState,
    player: 'player1' | 'player2',
    direction: 'up' | 'down' | 'left' | 'right'
  ) {
    const opposites: Record<string, string> = {
      up: 'down',
      down: 'up',
      left: 'right',
      right: 'left',
    };

    const playerState = gameState.players[player];
    if (opposites[direction] !== playerState.snake.direction) {
      playerState.snake.nextDirection = direction;
    }
  }

  /**
   * Moves both snakes in multiplayer and checks for collisions/food
   * Returns updated game state with winner if game is over
   */
  moveMultiplayerSnakes(gameState: MultiplayerSnakeGameState): MultiplayerSnakeGameState {
    const p1 = gameState.players.player1;
    const p2 = gameState.players.player2;

    // Update directions
    if (p1.alive) p1.snake.direction = p1.snake.nextDirection;
    if (p2.alive) p2.snake.direction = p2.snake.nextDirection;

    // Calculate new head positions
    const newHeads: { player1?: SnakePosition; player2?: SnakePosition } = {};

    if (p1.alive) {
      const head1 = p1.snake.body[0];
      newHeads.player1 = this.calculateNewHead(head1, p1.snake.direction);
      // Wrap around borders for player 1
      newHeads.player1 = this.wrapPosition(newHeads.player1, gameState.grid);
    }

    if (p2.alive) {
      const head2 = p2.snake.body[0];
      newHeads.player2 = this.calculateNewHead(head2, p2.snake.direction);
      // Wrap around borders for player 2
      newHeads.player2 = this.wrapPosition(newHeads.player2, gameState.grid);
    }

    // Check collisions before moving
    if (newHeads.player1 && p1.alive) {
      // Check self collision only
      if (this.checkCollision(newHeads.player1, p1.snake.body)) {
        p1.alive = false;
      }
    }

    if (newHeads.player2 && p2.alive) {
      // Check self collision only
      if (this.checkCollision(newHeads.player2, p2.snake.body)) {
        p2.alive = false;
      }
    }

    // Move alive snakes
    if (p1.alive && newHeads.player1) {
      p1.snake.body.unshift(newHeads.player1);

      // Check food collision
      let ateFood = false;
      gameState.food = gameState.food.filter((food) => {
        if (food.x === newHeads.player1!.x && food.y === newHeads.player1!.y) {
          p1.score += 10;
          ateFood = true;
          return false;
        }
        return true;
      });

      if (ateFood) {
        // Add new food
        const allSnakeParts = [...p1.snake.body, ...p2.snake.body];
        gameState.food.push(this.generateFood(allSnakeParts));
      } else {
        p1.snake.body.pop();
      }
    }

    if (p2.alive && newHeads.player2) {
      p2.snake.body.unshift(newHeads.player2);

      // Check food collision
      let ateFood = false;
      gameState.food = gameState.food.filter((food) => {
        if (food.x === newHeads.player2!.x && food.y === newHeads.player2!.y) {
          p2.score += 10;
          ateFood = true;
          return false;
        }
        return true;
      });

      if (ateFood) {
        // Add new food
        const allSnakeParts = [...p1.snake.body, ...p2.snake.body];
        gameState.food.push(this.generateFood(allSnakeParts));
      } else {
        p2.snake.body.pop();
      }
    }

    // Check for game over (first to 5 points wins OR opponent dies)
    if (!p1.alive && !p2.alive) {
      // Both dead - higher score wins
      gameState.status = 'finished';
      gameState.winner = p1.score > p2.score ? 'player1' : p2.score > p1.score ? 'player2' : null;
    } else if (!p1.alive) {
      gameState.status = 'finished';
      gameState.winner = 'player2';
    } else if (!p2.alive) {
      gameState.status = 'finished';
      gameState.winner = 'player1';
    } else if (p1.score >= 50 || p2.score >= 50) {
      // First to 50 points wins (5 food items)
      gameState.status = 'finished';
      gameState.winner = p1.score > p2.score ? 'player1' : 'player2';
    }

    return gameState;
  }

  /**
   * Helper: Calculate new head position based on direction
   */
  private calculateNewHead(head: SnakePosition, direction: string): SnakePosition {
    switch (direction) {
      case 'up':
        return { x: head.x, y: head.y - 1 };
      case 'down':
        return { x: head.x, y: head.y + 1 };
      case 'left':
        return { x: head.x - 1, y: head.y };
      case 'right':
        return { x: head.x + 1, y: head.y };
      default:
        return head;
    }
  }

  /**
   * Helper: Check if position is out of bounds
   */
  private isOutOfBounds(pos: SnakePosition, grid: { width: number; height: number }): boolean {
    return pos.x < 0 || pos.x >= grid.width || pos.y < 0 || pos.y >= grid.height;
  }

  /**
   * Helper: Check if position collides with snake body
   */
  private checkCollision(pos: SnakePosition, body: SnakePosition[]): boolean {
    return body.some((segment) => segment.x === pos.x && segment.y === pos.y);
  }

  /**
   * Helper: Wrap position around borders
   */
  private wrapPosition(pos: SnakePosition, grid: { width: number; height: number }): SnakePosition {
    const wrapped = { ...pos };
    if (wrapped.x < 0) {
      wrapped.x = grid.width - 1;
    } else if (wrapped.x >= grid.width) {
      wrapped.x = 0;
    }
    if (wrapped.y < 0) {
      wrapped.y = grid.height - 1;
    } else if (wrapped.y >= grid.height) {
      wrapped.y = 0;
    }
    return wrapped;
  }

  /**
   * Finishes a multiplayer Snake match
   */
  async finishMultiplayerSnakeMatch(
    gameId: string,
    player1Score: number,
    player2Score: number,
    winnerId: number,
    duration: number
  ): Promise<Match> {
    const match = await this.matchRepo.findOne({
      where: { gameId },
      relations: ['player1', 'player2'],
    });

    if (!match) {
      throw new Error(`Snake match with gameId ${gameId} not found`);
    }

    if (match.status === 'finished') {
      throw new Error('Match already finished');
    }

    match.player1Score = player1Score;
    match.player2Score = player2Score;
    match.duration = duration;
    match.status = 'finished';
    match.finishedAt = new Date();
    match.winner = winnerId === match.player1.id ? match.player1 : match.player2;

    const saved = await this.matchRepo.save(match);

    // Update both users' stats
    if (match.player1) {
      const user1 = await this.userRepo.findOne({ where: { id: match.player1.id } });
      if (user1) {
        user1.totalScore = (user1.totalScore || 0) + player1Score;
        // Update wins/losses
        if (winnerId === match.player1.id) {
          user1.gamesWon = (user1.gamesWon || 0) + 1;
        } else {
          user1.gamesLost = (user1.gamesLost || 0) + 1;
        }
        await this.userRepo.save(user1);
      }
    }

    if (match.player2) {
      const user2 = await this.userRepo.findOne({ where: { id: match.player2.id } });
      if (user2) {
        user2.totalScore = (user2.totalScore || 0) + player2Score;
        // Update wins/losses
        if (winnerId === match.player2.id) {
          user2.gamesWon = (user2.gamesWon || 0) + 1;
        } else {
          user2.gamesLost = (user2.gamesLost || 0) + 1;
        }
        await this.userRepo.save(user2);
      }
    }

    return saved;
  }
}
