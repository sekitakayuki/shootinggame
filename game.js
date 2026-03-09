const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const scoreElement = document.getElementById('scoreValue');
const startScreen = document.getElementById('startScreen');
const gameOverScreen = document.getElementById('gameOverScreen');
const finalScoreElement = document.getElementById('finalScore');
const restartBtn = document.getElementById('restartBtn');

let cw, ch;
let isPlaying = false;
let score = 0;
let animationId;

// Entities
let player;
let bullets = [];
let enemies = [];
let particles = [];
let enemyTimer = 0;
const ENEMY_SPAWN_RATE = 60; // Spawn every 60 frames roughly (at 60fps, 1 sec)

function resizeCanvas() {
    cw = window.innerWidth;
    ch = window.innerHeight;
    canvas.width = cw;
    canvas.height = ch;
}

window.addEventListener('resize', resizeCanvas);
resizeCanvas();

// Inputs
const keys = { left: false, right: false };
let touchStartX = 0;
let touchStartY = 0;
let touchCurrentX = 0;

// Utility functions
const randomBetween = (min, max) => Math.random() * (max - min) + min;
const distance = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);

class Player {
    constructor() {
        this.size = 20;
        this.x = cw / 2;
        this.y = ch - 80;
        this.speed = 5;
        this.color = '#0ff';
        this.targetX = this.x;
        
        // Shooting
        this.shootTimer = 0;
        this.shootInterval = 10; // Auto-shoot every 10 frames
        
        // Dodge (Flick up)
        this.isDodging = false;
        this.dodgeTimer = 0;
        this.dodgeDuration = 30; // 30 frames of invincibility/speed
        this.dodgeCooldown = 0;
    }

    draw() {
        ctx.save();
        ctx.translate(this.x, this.y);

        if (this.isDodging) {
            // Blink effect when dodging
            if (Math.floor(Date.now() / 50) % 2 === 0) {
                ctx.globalAlpha = 0.5;
            }
            ctx.shadowBlur = 30;
            ctx.shadowColor = '#fff';
        } else {
            ctx.shadowBlur = 15;
            ctx.shadowColor = this.color;
        }

        ctx.fillStyle = this.color;
        
        // Draw a neat spaceship shape (triangle pointing up)
        ctx.beginPath();
        ctx.moveTo(0, -this.size);
        ctx.lineTo(this.size, this.size);
        ctx.lineTo(0, this.size - 5);
        ctx.lineTo(-this.size, this.size);
        ctx.closePath();
        ctx.fill();

        // Core glow
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(0, 0, this.size / 3, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
    }

    update() {
        // Cooldowns
        if (this.dodgeCooldown > 0) this.dodgeCooldown--;

        if (this.isDodging) {
            this.dodgeTimer--;
            this.y -= 10; // move up slightly during dodge
            if (this.dodgeTimer <= 0) {
                this.isDodging = false;
                this.y = ch - 80;
            }
        } else {
            // Keyboard controls for testing on PC
            if (keys.left) this.targetX -= this.speed;
            if (keys.right) this.targetX += this.speed;

            // Smooth movement towards targetX (from touch)
            const dx = this.targetX - this.x;
            this.x += dx * 0.2;

            // Base position
            const diffY = (ch - 80) - this.y;
            this.y += diffY * 0.1;
        }

        // Constraints
        this.x = Math.max(this.size, Math.min(cw - this.size, this.x));
        this.targetX = Math.max(this.size, Math.min(cw - this.size, this.targetX));

        // Auto Shooting
        if (!this.isDodging && isPlaying) {
            this.shootTimer++;
            if (this.shootTimer >= this.shootInterval) {
                this.shoot();
                this.shootTimer = 0;
            }
        }
    }

    shoot() {
        bullets.push(new Bullet(this.x, this.y - this.size, -15, '#0ff'));
    }

    dodge() {
        if (this.dodgeCooldown <= 0 && !this.isDodging) {
            this.isDodging = true;
            this.dodgeTimer = this.dodgeDuration;
            this.dodgeCooldown = 120; // 2 seconds cooldown
            createParticles(this.x, this.y, 20, '#fff');
        }
    }
}

class Bullet {
    constructor(x, y, vy, color) {
        this.x = x;
        this.y = y;
        this.vy = vy;
        this.size = 3;
        this.color = color;
        this.markedForDeletion = false;
    }

    draw() {
        ctx.save();
        ctx.shadowBlur = 10;
        ctx.shadowColor = this.color;
        ctx.fillStyle = this.color;
        
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
        
        // Bullet trail
        ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.fillRect(this.x - 1, this.y, 2, 15);
        
        ctx.restore();
    }

    update() {
        this.y += this.vy;
        if (this.y < -50 || this.y > ch + 50) {
            this.markedForDeletion = true;
        }
    }
}

class Enemy {
    constructor() {
        this.size = randomBetween(15, 30);
        this.x = randomBetween(this.size, cw - this.size);
        this.y = -this.size - 50;
        this.vy = randomBetween(2, 5);
        this.color = '#f0f';
        this.markedForDeletion = false;
        this.hp = Math.floor(this.size / 10);
    }

    draw() {
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.shadowBlur = 15;
        ctx.shadowColor = this.color;
        ctx.strokeStyle = this.color;
        ctx.lineWidth = 3;
        
        // Draw diamond shape
        ctx.beginPath();
        ctx.moveTo(0, -this.size);
        ctx.lineTo(this.size, 0);
        ctx.lineTo(0, this.size);
        ctx.lineTo(-this.size, 0);
        ctx.closePath();
        ctx.stroke();

        ctx.fillStyle = 'rgba(255, 0, 255, 0.2)';
        ctx.fill();
        ctx.restore();
    }

    update() {
        this.y += this.vy;
        if (this.y > ch + 50) {
            this.markedForDeletion = true;
        }
    }
}

class Particle {
    constructor(x, y, color) {
        this.x = x;
        this.y = y;
        this.vx = randomBetween(-5, 5);
        this.vy = randomBetween(-5, 5);
        this.size = randomBetween(1, 4);
        this.color = color;
        this.alpha = 1;
        this.decay = randomBetween(0.02, 0.05);
        this.markedForDeletion = false;
    }

    draw() {
        ctx.save();
        ctx.globalAlpha = this.alpha;
        ctx.shadowBlur = 10;
        ctx.shadowColor = this.color;
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    update() {
        this.x += this.vx;
        this.y += this.vy;
        this.alpha -= this.decay;
        if (this.alpha <= 0) {
            this.markedForDeletion = true;
        }
    }
}

function createParticles(x, y, count, color) {
    for (let i = 0; i < count; i++) {
        particles.push(new Particle(x, y, color));
    }
}

function spawnEnemy() {
    enemyTimer++;
    // Spawn faster as score goes up
    const currentSpawnRate = Math.max(15, ENEMY_SPAWN_RATE - Math.floor(score / 500));
    
    if (enemyTimer >= currentSpawnRate) {
        enemies.push(new Enemy());
        enemyTimer = 0;
    }
}

function updateScore(add) {
    score += add;
    scoreElement.innerText = score;
}

function drawBackground() {
    ctx.fillStyle = 'rgba(5, 5, 16, 0.3)';
    ctx.fillRect(0, 0, cw, ch);
    
    // Starfield effect
    ctx.fillStyle = '#fff';
    for(let i=0; i<3; i++) {
        ctx.globalAlpha = Math.random();
        ctx.fillRect(Math.random() * cw, Math.random() * ch, 1, 1);
    }
    ctx.globalAlpha = 1;
}

function gameOver() {
    isPlaying = false;
    cancelAnimationFrame(animationId);
    finalScoreElement.innerText = score;
    gameOverScreen.classList.remove('hidden');
    createParticles(player.x, player.y, 50, '#ff0');
}

function gameLoop() {
    if (!isPlaying) return;
    
    drawBackground();

    // Player update & draw
    player.update();
    player.draw();

    spawnEnemy();

    // Bullets
    bullets.forEach((b, index) => {
        b.update();
        b.draw();
    });
    
    // Enemies
    enemies.forEach((enemy, eIndex) => {
        enemy.update();
        enemy.draw();

        // Collision with player
        if (!player.isDodging && distance(player.x, player.y, enemy.x, enemy.y) < player.size + enemy.size * 0.8) {
            gameOver();
        }

        // Collision with bullets
        bullets.forEach((b, bIndex) => {
            if (distance(b.x, b.y, enemy.x, enemy.y) < enemy.size + b.size) {
                // Hit
                enemy.hp--;
                b.markedForDeletion = true;
                createParticles(b.x, b.y, 5, '#0ff');
                
                if (enemy.hp <= 0) {
                    enemy.markedForDeletion = true;
                    createParticles(enemy.x, enemy.y, 15, '#f0f');
                    updateScore(100);
                }
            }
        });
    });

    // Particles
    particles.forEach((p, index) => {
        p.update();
        p.draw();
    });

    // Filtering marked entities
    bullets = bullets.filter(b => !b.markedForDeletion);
    enemies = enemies.filter(e => !e.markedForDeletion);
    particles = particles.filter(p => !p.markedForDeletion);

    animationId = requestAnimationFrame(gameLoop);
}

function initGame() {
    player = new Player();
    bullets = [];
    enemies = [];
    particles = [];
    score = 0;
    updateScore(0);
}

function startGame() {
    startScreen.classList.add('hidden');
    gameOverScreen.classList.add('hidden');
    initGame();
    isPlaying = true;
    gameLoop();
}

// Event Listeners
startScreen.addEventListener('click', startGame);
startScreen.addEventListener('touchstart', (e) => {
    e.preventDefault();
    startGame();
}, {passive: false});

restartBtn.addEventListener('click', startGame);
restartBtn.addEventListener('touchstart', (e) => {
    e.preventDefault();
    startGame();
}, {passive: false});

// Touch controls
canvas.addEventListener('touchstart', (e) => {
    e.preventDefault();
    const touch = e.touches[0];
    touchStartX = touch.clientX;
    touchStartY = touch.clientY;
    
    if (isPlaying) {
        player.targetX = touchStartX;
    }
}, {passive: false});

canvas.addEventListener('touchmove', (e) => {
    e.preventDefault();
    if (!isPlaying) return;
    const touch = e.touches[0];
    touchCurrentX = touch.clientX;
    const touchCurrentY = touch.clientY;
    
    player.targetX = touchCurrentX;
    
    // Detect UP flick
    if (touchStartY - touchCurrentY > 50) {
        player.dodge();
        touchStartY = touchCurrentY; // Reset to prevent continuous dodging
    }
}, {passive: false});

// Mouse/Keyboard fallbacks for testing
canvas.addEventListener('mousedown', (e) => {
    if (isPlaying) player.targetX = e.clientX;
});
canvas.addEventListener('mousemove', (e) => {
    if (isPlaying && e.buttons === 1) player.targetX = e.clientX;
});

window.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') keys.left = true;
    if (e.key === 'ArrowRight') keys.right = true;
    if (e.key === 'ArrowUp') player.dodge();
});

window.addEventListener('keyup', (e) => {
    if (e.key === 'ArrowLeft') keys.left = false;
    if (e.key === 'ArrowRight') keys.right = false;
});
