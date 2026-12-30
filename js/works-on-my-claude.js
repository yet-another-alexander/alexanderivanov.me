// Pixel animation for "Works on My Claude": two people argue by pasting each other's replies into Claude.
(function () {
	"use strict";

	var figure = document.querySelector(".pixel-scene");
	if (!figure) return;
	var canvas = figure.querySelector("canvas");
	var ctx = canvas.getContext("2d");
	var W = canvas.width;
	var FPS = 12;

	/* ---------- Script ---------- */

	// The first turn is a plain question; every later one goes through the speaker's Claude.
	// moods: how annoyed [left, right] are during the turn, 0 to 2.
	var TURNS = [
		{ speaker: 0, lines: ["IS THIS A BUG?"], moods: [0, 0], direct: true },
		{ speaker: 1, lines: ["MY CLAUDE SAYS", "NO."], moods: [0, 0] },
		{ speaker: 0, lines: ["MY CLAUDE SAYS", "YES."], moods: [1, 0] },
		{ speaker: 1, lines: ["MY CLAUDE", "IS SURE."], moods: [1, 1] },
		{ speaker: 0, lines: ["MY CLAUDE", "KNOWS FOR SURE."], moods: [2, 1] }
	];
	var STEPS = [
		{ name: "paste", label: "PASTE", seconds: 1 },
		{ name: "think", label: "THINKING", seconds: 1.1 },
		{ name: "copy", label: "COPY", seconds: 1 },
		{ name: "send", label: "SEND", seconds: 2.2 }
	];
	var FINALE = { name: "rest", label: "REPEAT", seconds: 2.5, turn: { lines: [], moods: [2, 2] } };

	var timeline = [];
	TURNS.forEach(function (turn) {
		STEPS.forEach(function (step) {
			if (turn.direct && step.name !== "send") return;
			timeline.push({ name: step.name, label: turn.direct ? "ASK" : step.label, seconds: step.seconds, turn: turn });
		});
	});
	timeline.push(FINALE);

	/* ---------- Colours ---------- */

	var FIXED = {
		skinA: "#e3ab82", skinB: "#a86f4a", hairA: "#5a3a28", hairB: "#7d63a0", shirtA: "#5b84a8", shirtB: "#a8648f",
		flushed: "#d2604a", ink: "#2b1b17", claude: "#d97757", claudeDark: "#b45a3c", paper: "#fbf6e6", paperInk: "#8b8573",
		laptop: "#8d97a3", laptopDark: "#69737f"
	};
	// Computed styles are live, so reading them on every frame follows the theme button by itself.
	var themed = {};
	["text", "muted", "border", "accent", "surface"].forEach(function (name) {
		var probe = document.createElement("span");
		probe.hidden = true;
		probe.style.color = "var(--" + name + ")";
		figure.appendChild(probe);
		themed[name] = getComputedStyle(probe);
	});
	var colour = function (name) { return FIXED[name] || themed[name].color; };

	/* ---------- Drawing primitives ---------- */

	var rect = function (name, x, y, w, h) {
		ctx.fillStyle = colour(name);
		ctx.fillRect(Math.round(x), Math.round(y), w, h);
	};
	var sprite = function (rows, key, x, y) {
		rows.forEach(function (row, dy) {
			row.split("").forEach(function (cell, dx) {
				if (key[cell]) rect(key[cell], x + dx, y + dy, 1, 1);
			});
		});
	};

	// Font, 5 rows high: each character is one row in base 32, its bits running left to right.
	// Letters are 3 pixels wide unless WIDE says otherwise.
	var WIDE = { M: 5, N: 4, W: 5 };
	var FONT = {
		A: "25755", B: "65656", C: "34443", D: "65556", E: "74647", F: "74644", G: "34553", H: "55755", I: "72227",
		K: "55655", L: "44447", M: "hrlhh", N: "9db99", O: "25552", P: "65644", R: "65655", S: "34216", T: "72222",
		U: "55557", W: "hhlrh", Y: "55222", ".": "00002", "?": "61202", " ": "00000"
	};
	var letterWidth = function (letter) { return WIDE[letter] || 3; };
	var textWidth = function (text, scale) {
		return text.split("").reduce(function (sum, letter) { return sum + letterWidth(letter) + 1; }, -1) * scale;
	};
	var write = function (text, name, x, y, scale) {
		text.split("").forEach(function (letter) {
			var width = letterWidth(letter);
			FONT[letter].split("").forEach(function (digit, row) {
				var bits = parseInt(digit, 32);
				for (var col = 0; col < width; col++) {
					if (bits & (1 << (width - 1 - col))) rect(name, x + col * scale, y + row * scale, scale, scale);
				}
			});
			x += (width + 1) * scale;
		});
	};
	var writeCentred = function (text, name, x, y, scale) {
		write(text, name, Math.round(x - textWidth(text, scale) / 2), y, scale);
	};

	/* ---------- Cast ---------- */

	var HEADS = [
		["..hhhhhhhh..", ".hhhhhhhhhh.", "hhhhhhhhhhhh", "hhhssssssshh", "hssssssssssh", "ssssssssssss",
		 "ssssssssssss", ".ssssssssss.", ".ssssssssss.", "..ssssssss..", "....ssss...."],
		["..hhhhhhhh..", ".hhhhhhhhhh.", "hhhhhhhhhhhh", "hhssshhhhhhh", "hssssssssshh", "hssssssssssh",
		 "hssssssssssh", "hssssssssssh", "hssssssssssh", "hhsssssssshh", "hh..ssss..hh"]
	];
	var FACES = [
		["............", "...e....e...", "...e....e...", "............", ".....ee....."],
		["..ee....ee..", "...e....e...", "...e....e...", "............", "....eeee...."],
		["..e......e..", "...e....e...", "...e....e...", "............", ".....ee.....", "....e..e...."]
	];
	var BODY = ["......bbbbbb......", "...bbbbbbbbbbbb...", "..bbbbbbbbbbbbbb..", ".bbbbbbbbbbbbbbbb."];
	var CLAUDE = [
		".......cc.......", ".......cc.......", ".cccccccccccccc.", ".cccccccccccccc.", ".cccccccccccccc.", "cccccccccccccccc",
		"cccccccccccccccc", ".cccccccccccccc.", ".cccccccccccccc.", ".dddddddddddddd.", "...dd......dd...", "...dd......dd..."
	];

	var HOMES = [30, 138];   // centre of each person and the Claude above them
	var LANES = [50, 118];   // where messages travel up and down
	var LANE_TOP = 16;
	var LANE_BOTTOM = 80;

	var drawPerson = function (who, mood, typing, frame) {
		var side = who ? "B" : "A";
		var x = HOMES[who];
		var shake = mood === 2 && frame % 4 < 2 ? 1 : 0;
		var skin = mood === 2 ? "flushed" : "skin" + side;

		sprite(BODY, { b: "shirt" + side }, x - 9, 73);
		rect("shirt" + side, x - 9, 77, 18, 11);
		sprite(HEADS[who], { h: "hair" + side, s: skin }, x - 6 + shake, 62);
		sprite(FACES[mood], { e: "ink" }, x - 6 + shake, 66);
		if (mood === 2) {
			var rise = Math.floor(frame / 2) % 6;
			rect("muted", x - 10, 63 - rise, 2, 2);
			rect("muted", x + 8, 63 - (rise + 3) % 6, 2, 2);
		}

		rect("laptop", x - 8, 80, 16, 9);
		rect("laptopDark", x - 1, 84, 2, 2);
		var tap = typing && frame % 4 < 2 ? 1 : 0;
		rect(skin, x - 11, 86 - tap, 3, 3);
		rect(skin, x + 8, 85 + tap, 3, 3);
		rect("muted", x - 17, 89, 34, 2);
		rect("muted", x - 15, 91, 2, 8);
		rect("muted", x + 13, 91, 2, 8);
	};

	var drawClaude = function (who, thinking, frame) {
		var x = HOMES[who];
		var y = 10 - (thinking && frame % 6 < 3 ? 1 : 0);
		writeCentred("CLAUDE", "muted", x, 1, 1);
		sprite(CLAUDE, { c: "claude", d: "claudeDark" }, x - 8, y);
		var blink = frame % 40 < 2;
		[x - 4, x + 2].forEach(function (eye) { rect("ink", eye, y + (blink ? 6 : 4), 2, blink ? 1 : 3); });
		if (thinking) {
			for (var i = 0; i <= Math.floor(frame / 3) % 3; i++) rect("claude", x - 5 + i * 4, 26, 2, 2);
		}
	};

	var drawTracks = function () {
		LANES.forEach(function (x) {
			for (var y = LANE_TOP; y < LANE_BOTTOM; y += 4) rect("border", x, y, 1, 2);
		});
		for (var x = LANES[0]; x < LANES[1]; x += 4) rect("border", x, LANE_BOTTOM, 2, 1);
	};

	var drawMessage = function (x, y) {
		rect("paperInk", x - 5, y - 6, 10, 12);
		rect("paper", x - 4, y - 5, 8, 10);
		[[-3, 5], [-1, 6], [1, 4], [3, 6]].forEach(function (line) { rect("paperInk", x - 3, y + line[0], line[1], 1); });
	};

	var drawBubble = function (lines, who) {
		var w = Math.max.apply(null, lines.map(function (line) { return textWidth(line, 1); })) + 8;
		var h = lines.length * 7 + 5;
		var x = Math.round(W / 2 - w / 2);
		var y = 64 - h;
		rect("text", x + 1, y, w - 2, h);
		rect("text", x, y + 1, w, h - 2);
		rect("surface", x + 1, y + 1, w - 2, h - 2);
		// The tail is a small triangle whose straight edge is on the speaker's side.
		for (var i = 0; i < 4; i++) {
			var size = 5 - i;
			var left = who ? x + w - 4 - size : x + 4;
			rect("text", left, y + h - 1 + i, size, 1);
			if (size > 2) rect("surface", left + 1, y + h - 1 + i, size - 2, 1);
		}
		lines.forEach(function (line, i) { writeCentred(line, "text", W / 2, y + 3 + i * 7, 1); });
	};

	/* ---------- Playback ---------- */

	var between = function (from, to, progress) { return from + (to - from) * progress; };

	var draw = function (scene, progress, frame) {
		var who = scene.turn.speaker;
		var is = function (name) { return scene.name === name; };
		// Messages pause briefly at both ends so each hop can be read.
		var travel = Math.min(1, Math.max(0, (progress - 0.12) / 0.76));

		ctx.clearRect(0, 0, W, canvas.height);
		drawTracks();
		[0, 1].forEach(function (person) {
			drawClaude(person, is("think") && person === who, frame);
			drawPerson(person, scene.turn.moods[person], !is("think") && person === who, frame);
		});
		writeCentred(scene.label, "accent", W / 2, 12, 2);

		if (is("send")) {
			drawBubble(scene.turn.lines, who);
			drawMessage(between(LANES[who], LANES[1 - who], travel), LANE_BOTTOM);
		} else if (is("paste")) {
			drawMessage(LANES[who], between(LANE_BOTTOM, LANE_TOP, travel));
		} else if (is("copy")) {
			drawMessage(LANES[who], between(LANE_TOP, LANE_BOTTOM, travel));
		}
	};

	var LENGTH = timeline.reduce(function (sum, scene) { return sum + scene.seconds; }, 0);
	var drawAt = function (frame) {
		var time = (frame / FPS) % LENGTH;
		var i = 0;
		while (time >= timeline[i].seconds) time -= timeline[i++].seconds;
		draw(timeline[i], time / timeline[i].seconds, frame);
	};

	figure.hidden = false;

	var STILL = Math.round(11.8 * FPS);   // "MY CLAUDE SAYS YES", halfway across
	var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
	var frame = reduced ? STILL : 0;
	drawAt(frame);

	// Runs only while on screen. With reduced motion the frame stays put and is only redrawn for theme changes.
	var timer = null;
	new IntersectionObserver(function (entries) {
		clearInterval(timer);
		if (!entries[entries.length - 1].isIntersecting) return;
		timer = setInterval(function () { drawAt(reduced ? STILL : ++frame); }, 1000 / FPS);
	}).observe(canvas);
})();
