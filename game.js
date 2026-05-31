const DIFFICULTY_CONFIG = {
    easy: { rows: 4, cols: 4, pairs: 8 },
    normal: { rows: 4, cols: 6, pairs: 12 },
    hard: { rows: 6, cols: 6, pairs: 18 }
};

const CARD_COLORS = [
    '#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4',
    '#FFEAA7', '#DDA0DD', '#98D8C8', '#F7DC6F',
    '#BB8FCE', '#85C1E9', '#F8B500', '#FF8C42',
    '#6C5CE7', '#A8E6CF', '#FFD93D', '#FF6B9D',
    '#C56CF0', '#81ECEC'
];

const CARD_SYMBOLS = ['⭐', '❤️', '🌙', '☀️', '🌸', '🍀', '🎵', '🎈',
    '🦋', '🌈', '🍎', '🎁', '🌻', '🐱', '🐶', '🦄',
    '🍰', '🎯'];

class MemoryGame {
    constructor() {
        this.canvas = document.getElementById('gameCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.difficultySelect = document.getElementById('difficulty');
        this.restartBtn = document.getElementById('restartBtn');
        this.timerEl = document.getElementById('timer');
        this.movesEl = document.getElementById('moves');
        this.bestEl = document.getElementById('best');
        this.resultModal = document.getElementById('resultModal');
        this.finalTimeEl = document.getElementById('finalTime');
        this.finalMovesEl = document.getElementById('finalMoves');
        this.newRecordEl = document.getElementById('newRecord');
        this.playAgainBtn = document.getElementById('playAgainBtn');

        this.cards = [];
        this.flippedCards = [];
        this.matchedPairs = 0;
        this.moves = 0;
        this.startTime = null;
        this.timerInterval = null;
        this.isProcessing = false;
        this.isLocked = false;
        this.gameStarted = false;
        this.pendingTimeouts = [];

        this.cardWidth = 80;
        this.cardHeight = 100;
        this.cardGap = 12;

        this.init();
    }

    init() {
        this.setupEventListeners();
        this.loadBestRecord();
        this.startNewGame();
    }

    setupEventListeners() {
        this.canvas.addEventListener('click', (e) => this.handleCardClick(e));
        this.difficultySelect.addEventListener('change', () => this.startNewGame());
        this.restartBtn.addEventListener('click', () => this.startNewGame());
        this.playAgainBtn.addEventListener('click', () => {
            this.hideResultModal();
            this.startNewGame();
        });
    }

    getCurrentDifficulty() {
        return this.difficultySelect.value;
    }

    getConfig() {
        return DIFFICULTY_CONFIG[this.getCurrentDifficulty()];
    }

    loadBestRecord() {
        const difficulty = this.getCurrentDifficulty();
        const best = localStorage.getItem(`memoryGame_best_${difficulty}`);
        if (best) {
            const data = JSON.parse(best);
            this.bestEl.textContent = `${data.moves}步/${this.formatTime(data.time)}`;
        } else {
            this.bestEl.textContent = '--';
        }
    }

    saveBestRecord(time, moves) {
        const difficulty = this.getCurrentDifficulty();
        const key = `memoryGame_best_${difficulty}`;
        const currentBest = localStorage.getItem(key);
        
        if (!currentBest) {
            localStorage.setItem(key, JSON.stringify({ time, moves }));
            return true;
        }
        
        const bestData = JSON.parse(currentBest);
        const currentScore = moves * 1000 + time;
        const bestScore = bestData.moves * 1000 + bestData.time;
        
        if (currentScore < bestScore) {
            localStorage.setItem(key, JSON.stringify({ time, moves }));
            return true;
        }
        
        return false;
    }

    startNewGame() {
        this.stopTimer();
        this.clearPendingTimeouts();
        this.resetGameState();
        this.initializeCards();
        this.resizeCanvas();
        this.loadBestRecord();
        this.draw();
    }

    clearPendingTimeouts() {
        this.pendingTimeouts.forEach(id => clearTimeout(id));
        this.pendingTimeouts = [];
    }

    resetGameState() {
        this.flippedCards = [];
        this.matchedPairs = 0;
        this.moves = 0;
        this.startTime = null;
        this.isProcessing = false;
        this.isLocked = false;
        this.gameStarted = false;
        this.updateMovesDisplay();
        this.updateTimerDisplay(0);
    }

    initializeCards() {
        const config = this.getConfig();
        const totalCards = config.rows * config.cols;
        const pairCount = totalCards / 2;

        const cardValues = [];
        for (let i = 0; i < pairCount; i++) {
            cardValues.push(i, i);
        }

        this.shuffleArray(cardValues);

        this.cards = [];
        for (let row = 0; row < config.rows; row++) {
            for (let col = 0; col < config.cols; col++) {
                const index = row * config.cols + col;
                this.cards.push({
                    value: cardValues[index],
                    row,
                    col,
                    isFlipped: false,
                    isMatched: false,
                    flipProgress: 0
                });
            }
        }
    }

    shuffleArray(array) {
        for (let i = array.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [array[i], array[j]] = [array[j], array[i]];
        }
    }

    resizeCanvas() {
        const config = this.getConfig();
        const padding = 20;
        
        this.canvas.width = config.cols * (this.cardWidth + this.cardGap) - this.cardGap + padding * 2;
        this.canvas.height = config.rows * (this.cardHeight + this.cardGap) - this.cardGap + padding * 2;
        
        this.canvasPadding = padding;
    }

    handleCardClick(e) {
        if (this.isLocked || this.isProcessing) return;
        if (this.flippedCards.length >= 2) return;

        const rect = this.canvas.getBoundingClientRect();
        const x = (e.clientX - rect.left) * (this.canvas.width / rect.width);
        const y = (e.clientY - rect.top) * (this.canvas.height / rect.height);

        const card = this.getCardAtPosition(x, y);
        
        if (card && !card.isFlipped && !card.isMatched) {
            if (!this.gameStarted) {
                this.startGame();
            }
            this.flipCard(card);
        }
    }

    getCardAtPosition(x, y) {
        const config = this.getConfig();
        const padding = this.canvasPadding;
        
        for (const card of this.cards) {
            const cardX = padding + card.col * (this.cardWidth + this.cardGap);
            const cardY = padding + card.row * (this.cardHeight + this.cardGap);
            
            if (x >= cardX && x <= cardX + this.cardWidth &&
                y >= cardY && y <= cardY + this.cardHeight) {
                return card;
            }
        }
        return null;
    }

    startGame() {
        this.gameStarted = true;
        this.startTime = Date.now();
        this.startTimer();
    }

    startTimer() {
        this.timerInterval = setInterval(() => {
            const elapsed = Math.floor((Date.now() - this.startTime) / 1000);
            this.updateTimerDisplay(elapsed);
        }, 1000);
    }

    stopTimer() {
        if (this.timerInterval) {
            clearInterval(this.timerInterval);
            this.timerInterval = null;
        }
    }

    updateTimerDisplay(seconds) {
        this.timerEl.textContent = this.formatTime(seconds);
    }

    formatTime(seconds) {
        const mins = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }

    updateMovesDisplay() {
        this.movesEl.textContent = this.moves;
    }

    flipCard(card) {
        card.isFlipped = true;
        this.flippedCards.push(card);
        this.animateFlip(card, () => {
            this.draw();
        });

        if (this.flippedCards.length >= 2) {
            this.isLocked = true;
            this.moves++;
            this.updateMovesDisplay();
            this.checkMatch();
        }
    }

    animateFlip(card, callback) {
        const duration = 300;
        const startTime = Date.now();
        const startProgress = card.flipProgress;
        const targetProgress = card.isFlipped ? 1 : 0;

        const animate = () => {
            const elapsed = Date.now() - startTime;
            const progress = Math.min(elapsed / duration, 1);
            const easeProgress = 1 - Math.pow(1 - progress, 3);
            
            card.flipProgress = startProgress + (targetProgress - startProgress) * easeProgress;
            this.draw();

            if (progress < 1) {
                requestAnimationFrame(animate);
            } else {
                callback && callback();
            }
        };

        requestAnimationFrame(animate);
    }

    checkMatch() {
        const [card1, card2] = this.flippedCards;
        this.isProcessing = true;

        if (card1.value === card2.value) {
            const tid = setTimeout(() => {
                card1.isMatched = true;
                card2.isMatched = true;
                this.matchedPairs++;
                this.flippedCards = [];
                this.isProcessing = false;
                this.isLocked = false;
                this.draw();

                if (this.matchedPairs === this.getConfig().pairs) {
                    this.handleGameComplete();
                }
            }, 500);
            this.pendingTimeouts.push(tid);
        } else {
            const tid = setTimeout(() => {
                this.flipCardsBack();
            }, 1000);
            this.pendingTimeouts.push(tid);
        }
    }

    flipCardsBack() {
        const [card1, card2] = this.flippedCards;
        
        card1.isFlipped = false;
        card2.isFlipped = false;

        let animationsComplete = 0;
        const onAnimationComplete = () => {
            animationsComplete++;
            if (animationsComplete === 2) {
                this.flippedCards = [];
                this.isProcessing = false;
                this.isLocked = false;
            }
        };

        this.animateFlip(card1, onAnimationComplete);
        this.animateFlip(card2, onAnimationComplete);
    }

    handleGameComplete() {
        this.stopTimer();
        const finalTime = Math.floor((Date.now() - this.startTime) / 1000);
        
        this.finalTimeEl.textContent = this.formatTime(finalTime);
        this.finalMovesEl.textContent = this.moves;
        
        const isNewRecord = this.saveBestRecord(finalTime, this.moves);
        this.newRecordEl.classList.toggle('hidden', !isNewRecord);
        
        this.loadBestRecord();
        
        setTimeout(() => {
            this.showResultModal();
        }, 500);
    }

    showResultModal() {
        this.resultModal.classList.remove('hidden');
    }

    hideResultModal() {
        this.resultModal.classList.add('hidden');
    }

    draw() {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        
        const gradient = this.ctx.createLinearGradient(0, 0, this.canvas.width, this.canvas.height);
        gradient.addColorStop(0, '#f0f4f8');
        gradient.addColorStop(1, '#d9e2ec');
        this.ctx.fillStyle = gradient;
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

        for (const card of this.cards) {
            this.drawCard(card);
        }
    }

    drawCard(card) {
        const padding = this.canvasPadding;
        const x = padding + card.col * (this.cardWidth + this.cardGap);
        const y = padding + card.row * (this.cardHeight + this.cardGap);
        
        const flipAngle = card.flipProgress * Math.PI;
        const scaleX = Math.cos(flipAngle);
        
        this.ctx.save();
        this.ctx.translate(x + this.cardWidth / 2, y + this.cardHeight / 2);
        this.ctx.scale(Math.abs(scaleX), 1);

        const radius = 12;

        if (scaleX > 0) {
            this.drawCardBack(radius);
        } else {
            this.drawCardFront(card, radius);
        }

        this.ctx.restore();
    }

    drawCardBack(radius) {
        const w = this.cardWidth / 2;
        const h = this.cardHeight / 2;

        this.ctx.beginPath();
        this.ctx.roundRect(-w, -h, this.cardWidth, this.cardHeight, radius);
        const gradient = this.ctx.createLinearGradient(-w, -h, w, h);
        gradient.addColorStop(0, '#667eea');
        gradient.addColorStop(1, '#764ba2');
        this.ctx.fillStyle = gradient;
        this.ctx.fill();

        this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
        this.ctx.lineWidth = 2;
        this.ctx.stroke();

        this.ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
        this.ctx.font = 'bold 32px Arial';
        this.ctx.textAlign = 'center';
        this.ctx.textBaseline = 'middle';
        this.ctx.fillText('?', 0, 0);

        this.ctx.beginPath();
        this.ctx.roundRect(-w + 8, -h + 8, this.cardWidth - 16, this.cardHeight - 16, radius - 4);
        this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
        this.ctx.lineWidth = 2;
        this.ctx.stroke();
    }

    drawCardFront(card, radius) {
        const w = this.cardWidth / 2;
        const h = this.cardHeight / 2;
        const color = CARD_COLORS[card.value % CARD_COLORS.length];
        const symbol = CARD_SYMBOLS[card.value % CARD_SYMBOLS.length];

        this.ctx.beginPath();
        this.ctx.roundRect(-w, -h, this.cardWidth, this.cardHeight, radius);
        this.ctx.fillStyle = '#ffffff';
        this.ctx.fill();

        this.ctx.strokeStyle = color;
        this.ctx.lineWidth = 4;
        this.ctx.stroke();

        this.ctx.beginPath();
        this.ctx.roundRect(-w + 6, -h + 6, this.cardWidth - 12, this.cardHeight - 12, radius - 4);
        this.ctx.fillStyle = color + '30';
        this.ctx.fill();
        this.ctx.strokeStyle = color + '80';
        this.ctx.lineWidth = 2;
        this.ctx.stroke();

        this.ctx.font = 'bold 40px Arial';
        this.ctx.textAlign = 'center';
        this.ctx.textBaseline = 'middle';
        this.ctx.fillText(symbol, 0, -5);

        this.ctx.fillStyle = color;
        this.ctx.font = 'bold 22px Arial';
        this.ctx.fillText((card.value + 1).toString(), 0, h - 20);

        if (card.isMatched) {
            this.ctx.beginPath();
            this.ctx.roundRect(-w, -h, this.cardWidth, this.cardHeight, radius);
            this.ctx.fillStyle = 'rgba(76, 175, 80, 0.15)';
            this.ctx.fill();
            
            this.ctx.fillStyle = '#4CAF50';
            this.ctx.font = 'bold 24px Arial';
            this.ctx.fillText('✓', w - 18, -h + 22);
        }
    }
}

document.addEventListener('DOMContentLoaded', () => {
    new MemoryGame();
});
