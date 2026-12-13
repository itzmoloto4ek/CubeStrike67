const express = require('express');
const http = require('http');
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
    cors: { origin: "*", methods: ["GET", "POST"] } // Разрешаем подключение с любых устройств
});

// Раздача статики (если понадобится)
app.use(express.static(__dirname));

const players = {}; 

io.on('connection', (socket) => {
    console.log('Игрок подключился:', socket.id);

    // Вход в игру
    socket.on('join', (data) => {
        // Ограничение на 30 игроков
        if (Object.keys(players).length >= 30) {
            socket.emit('serverFull');
            return;
        }

        players[socket.id] = {
            id: socket.id,
            name: data.name || 'Боец',
            team: data.team || 'blue',
            x: data.team === 'blue' ? -25 : 25,
            z: data.team === 'blue' ? -25 : 25,
            y: 1.7,
            rotY: 0,
            rotX: 0,
            hp: 100,
            alive: true
        };
        
        // Отправляем новичку всех текущих игроков
        socket.emit('currentPlayers', players);
        // Сообщаем остальным о новом игроке
        socket.broadcast.emit('newPlayer', players[socket.id]);
        console.log(`${players[socket.id].name} зашел за ${players[socket.id].team}`);
    });

    // Движение
    socket.on('move', (data) => {
        if (players[socket.id] && players[socket.id].alive) {
            players[socket.id].x = data.x;
            players[socket.id].y = data.y;
            players[socket.id].z = data.z;
            players[socket.id].rotY = data.rotY;
            players[socket.id].rotX = data.rotX;
            // Рассылаем всем остальным
            socket.broadcast.emit('playerMoved', players[socket.id]);
        }
    });

    // Выстрел (визуальный эффект для других)
    socket.on('shoot', (data) => {
        socket.broadcast.emit('playerShot', { id: socket.id, x: data.x, y: data.y, z: data.z });
    });

    // Попадание
    socket.on('hit', (data) => {
        const victim = players[data.targetId];
        if (victim && victim.alive) {
            victim.hp -= data.damage;
            // Если убили
            if (victim.hp <= 0) {
                victim.hp = 0;
                victim.alive = false;
                io.emit('playerDied', { id: victim.id, killerId: socket.id });
                // Труп остается на сервере (клиенты отрисуют)
            }
            // Отправляем жертве его новый HP
            io.to(victim.id).emit('takeDamage', { hp: victim.hp });
        }
    });

    // Возрождение
    socket.on('respawn', () => {
        if (players[socket.id]) {
            players[socket.id].hp = 100;
            players[socket.id].alive = true;
            players[socket.id].x = players[socket.id].team === 'blue' ? -25 : 25;
            players[socket.id].z = players[socket.id].team === 'blue' ? -25 : 25;
            
            socket.emit('youRespawned', players[socket.id]);
            socket.broadcast.emit('playerRespawned', players[socket.id]);
        }
    });

    // Отключение
    socket.on('disconnect', () => {
        console.log('Игрок отключился:', socket.id);
        delete players[socket.id];
        io.emit('playerDisconnected', socket.id);
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Сервер запущен на порту ${PORT}`);
});
