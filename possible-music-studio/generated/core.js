var PMCore = (function(exports) {
	Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
	// core/immutable.ts
	function freeze(value) {
		if (value && typeof value === "object" && !Object.isFrozen(value)) {
			for (const descriptor of Object.values(Object.getOwnPropertyDescriptors(value))) freeze(descriptor.value);
			Object.freeze(value);
		}
		return value;
	}
	// core/registry.ts
	function createRegistry(definitions) {
		const ids = Object.keys(definitions);
		for (const id of ids) {
			const d = definitions[id];
			if (!d.ic || !d.group || !d.assembly && !d.wireless && !Object.keys(d.ports).length) throw Error("Incomplete definition " + id);
		}
		freeze(definitions);
		function get(id) {
			if (!Object.hasOwn(definitions, id)) throw Error("Unknown instrument " + id);
			return definitions[id];
		}
		return freeze({
			ids,
			get
		});
	}
	// core/parameters.ts
	var ranges = {
		glide: [
			0,
			1500,
			" ms"
		],
		duty: [
			5,
			95,
			"%"
		],
		deviation: [
			0,
			3e3,
			" Hz"
		],
		feedback: [
			0,
			100,
			"%"
		],
		springTone: [
			400,
			9e3,
			" Hz",
			true
		],
		whiteMix: [
			0,
			100,
			"%"
		],
		pinkMix: [
			0,
			100,
			"%"
		],
		brownMix: [
			0,
			100,
			"%"
		],
		floorHz: [
			20,
			2e3,
			" Hz",
			true
		],
		ceilingHz: [
			2e3,
			2e4,
			" Hz",
			true
		],
		swell: [
			0,
			100,
			"%"
		],
		pace: [
			.25,
			3,
			"×"
		],
		detailMix: [
			0,
			100,
			"%"
		],
		bedMix: [
			0,
			100,
			"%"
		],
		discWear: [
			0,
			100,
			"%"
		],
		fmRatio: [
			.25,
			8,
			"×"
		],
		organ1: [
			0,
			100,
			"%"
		],
		organ2: [
			0,
			100,
			"%"
		],
		organ3: [
			0,
			100,
			"%"
		],
		organ4: [
			0,
			100,
			"%"
		],
		organ6: [
			0,
			100,
			"%"
		],
		organ8: [
			0,
			100,
			"%"
		],
		bassSaw: [
			0,
			100,
			"%"
		],
		bassSquare: [
			0,
			100,
			"%"
		],
		bassSub: [
			0,
			100,
			"%"
		],
		intervalA: [
			-24,
			24,
			" st"
		],
		intervalB: [
			-24,
			24,
			" st"
		],
		intervalC: [
			-24,
			24,
			" st"
		],
		voicePitch: [
			60,
			360,
			" Hz"
		],
		voiceRate: [
			.4,
			2,
			"×"
		],
		riseMs: [
			1,
			220,
			" ms"
		],
		fallMs: [
			10,
			800,
			" ms"
		],
		sense: [
			1,
			20,
			"×"
		],
		front: [
			0,
			100,
			"%"
		],
		mouth: [
			0,
			100,
			"%"
		],
		period: [
			.1,
			240,
			" s",
			true
		],
		dust: [
			0,
			100,
			"%"
		],
		scratch: [
			0,
			100,
			"%"
		],
		rumble: [
			0,
			100,
			"%"
		],
		warp: [
			0,
			100,
			"%"
		],
		groove: [
			0,
			100,
			"%"
		],
		room: [
			0,
			100,
			"%"
		],
		tail: [
			.4,
			40,
			" s",
			true
		],
		preDelay: [
			0,
			250,
			" ms"
		],
		damping: [
			0,
			100,
			"%"
		],
		diffusion: [
			0,
			100,
			"%"
		],
		width: [
			0,
			100,
			"%"
		],
		motion: [
			0,
			100,
			"%"
		],
		grainMs: [
			25,
			400,
			" ms",
			true
		],
		grainPitch: [
			-12,
			12,
			" st"
		],
		scatter: [
			0,
			100,
			"%"
		],
		historyMs: [
			0,
			1500,
			" ms"
		],
		grainPan: [
			0,
			100,
			"%"
		],
		wear: [
			0,
			100,
			"%"
		],
		saturation: [
			0,
			100,
			"%"
		],
		dullness: [
			0,
			100,
			"%"
		],
		wow: [
			0,
			100,
			"%"
		],
		flutter: [
			0,
			100,
			"%"
		],
		hiss: [
			0,
			100,
			"%"
		],
		dropouts: [
			0,
			100,
			"%"
		],
		drift: [
			0,
			100,
			"%"
		],
		bleed: [
			0,
			100,
			"%"
		],
		attack: [
			1,
			4e3,
			" ms",
			true
		],
		hold: [
			0,
			2e3,
			" ms"
		],
		decay: [
			1,
			4e3,
			" ms",
			true
		],
		sustain: [
			0,
			100,
			"%"
		],
		envTime: [
			0,
			4e3,
			" ms"
		],
		envRelease: [
			1,
			6e3,
			" ms",
			true
		],
		shiftOct: [
			-4,
			4,
			""
		],
		shiftSemi: [
			-12,
			12,
			""
		],
		shiftFine: [
			-100,
			100,
			" ct"
		],
		tune: [
			-50,
			50,
			" ct"
		],
		freq: [
			.05,
			2e4,
			" Hz",
			true
		],
		level: [
			0,
			100,
			"%"
		],
		volume: [
			0,
			100,
			"%"
		],
		cutoff: [
			20,
			2e4,
			" Hz",
			true
		],
		res: [
			-10,
			22,
			" dB"
		],
		rate: [
			.05,
			20,
			" Hz",
			true
		],
		spread: [
			0,
			70,
			" ct"
		],
		index: [
			0,
			12,
			""
		],
		tempo: [
			40,
			240,
			" BPM"
		],
		center: [
			20,
			18e3,
			" Hz",
			true
		],
		boost: [
			-24,
			24,
			" dB"
		],
		wet: [
			0,
			100,
			"%"
		],
		delay: [
			5,
			1100,
			" ms",
			true
		],
		size: [
			.2,
			5,
			" s"
		],
		depth: [
			0,
			100,
			"%"
		],
		drive: [
			1,
			100,
			"%"
		],
		bits: [
			2,
			12,
			" bit"
		],
		threshold: [
			-60,
			0,
			" dB"
		],
		ratio: [
			1,
			20,
			":1"
		],
		pan: [
			-100,
			100,
			"%"
		],
		release: [
			10,
			1e3,
			" ms",
			true
		]
	};
	var shapes = [
		"sine",
		"triangle",
		"square",
		"sawtooth"
	];
	var channels = "abcdefghijkl".split("");
	freeze(ranges);
	freeze(channels);
	freeze(shapes);
	var isInteger = (key) => [
		"intervalA",
		"intervalB",
		"intervalC",
		"bits",
		"pattern",
		"shiftOct",
		"shiftSemi",
		"shiftFine"
	].includes(key);
	function options(type, key) {
		if (key === "timbre") return [
			0,
			1,
			2
		];
		if (key === "noiseColour") return [
			0,
			1,
			2
		];
		if (key === "environment") return [
			0,
			1,
			2,
			3,
			4,
			5,
			6,
			7
		];
		if (key === "repeatText") return [0, 1];
		if (key === "shiftReference") return Array.from({ length: 128 }, (_, i) => i);
		if (key === "inputChoice" || key === "outputChoice") return [
			1,
			2,
			3,
			4,
			5,
			6,
			7,
			8
		];
		if (key === "shape") return shapes;
		if (key === "scale") return type === "spectrum" ? [
			.25,
			.5,
			1,
			2,
			4,
			8
		] : [
			.25,
			.5,
			1,
			1.5,
			2,
			4,
			8
		];
		if (key === "time") return [
			.1,
			.2,
			.5,
			1,
			2,
			5,
			10,
			20
		];
	}
	function parameter(type, key, value) {
		const choices = options(type, key);
		const range = ranges[key] ?? (type === "mix" || type === "mixPro" ? [
			0,
			100,
			"%"
		] : key === "pattern" ? [
			0,
			255,
			""
		] : void 0);
		if (!range && !choices) throw Error("Undefined parameter " + type + "." + key);
		const [min, max, unit, log] = range ?? [];
		return {
			key,
			value,
			choices,
			min,
			max,
			unit,
			integer: isInteger(key),
			scale: key === "freq" ? "frequency" : log ? "log" : "linear"
		};
	}
	// core/signals.ts
	var outputPort = (key) => /^send[1-8]?$/.test(key) || /^trig\d+$/.test(key);
	var channel = (k) => /^hit[0-7]$/.test(k);
	var exclusiveInput = (key) => /^(audio|phrases|notes)[1-8]$/.test(key) || channel(key) || [
		"notes",
		"phrases",
		"fire",
		"clockIn",
		"nextIn",
		"transposeIn"
	].includes(key);
	function portSignal(key, output = "audio") {
		if (key === "transposeIn" || /^notes[1-8]$/.test(key)) return "notes";
		if (/^phrases[1-8]$/.test(key)) return "phrases";
		if (channel(key) || key === "fire" || key === "clockIn" || key === "nextIn" || /^trig\d+$/.test(key)) return "trigger";
		if (key === "notes" || key === "phrases") return key;
		return /^send[1-8]?$/.test(key) ? output : "audio";
	}
	function accepts(source, destination, key, rule, modulated) {
		if (rule?.accepts) return rule.accepts.includes(source);
		return source === destination || source === "trigger" && key === "notes" || source === "envelope" && modulated;
	}
	// core/pricing.ts
	var list = freeze({
		pulseOsc: 28,
		operator: 26,
		dualRing: 22,
		ladder: 32,
		spring: 28,
		remote: 16,
		speech: 24,
		vocoder: 36,
		follower: 16,
		vowel: 20,
		audioInput: 16,
		tapeDeck: 40,
		sampler: 28,
		samplePlayer: 24,
		phraseOutput: 12,
		noteOutput: 12,
		audioOutput: 12,
		phraseSelector: 12,
		noteSelector: 12,
		audioSelector: 12,
		soundModule: 48,
		pianoRoll: 48,
		repeaterPro: 32,
		triggerRepeater: 16,
		triggerRepeaterPro: 32,
		repeater: 16,
		chordMaker: 20,
		voiceAllocator: 16,
		noteShift: 16,
		noteArp: 28,
		miniKeys: 12,
		mix: 16,
		mixPro: 36,
		osc: 24,
		filter: 20,
		scope: 30,
		out: 0,
		outputTrim: 0,
		lfo: 14,
		unison: 32,
		fm: 38,
		organ: 34,
		bass: 28,
		pad: 36,
		noise: 12,
		noisePro: 32,
		ambience: 36,
		vinylBasic: 18,
		white: 12,
		pink: 12,
		brown: 12,
		kick: 18,
		snare: 18,
		hat: 18,
		clap: 18,
		tom: 18,
		bell: 18,
		arp: 36,
		high: 20,
		band: 20,
		notch: 20,
		allpass: 20,
		peak: 24,
		loweq: 24,
		higheq: 24,
		vinyl: 32,
		verbPro: 52,
		granular: 48,
		smooth: 16,
		tape: 22,
		tapePro: 42,
		echo: 26,
		slap: 18,
		verb: 36,
		chorus: 24,
		flanger: 24,
		phaser: 24,
		tremolo: 24,
		vibrato: 24,
		autopan: 24,
		ring: 22,
		saturate: 20,
		fuzz: 24,
		crush: 20,
		compress: 30,
		limit: 28,
		gain: 12,
		stereo: 14,
		invert: 10,
		spectrum: 34,
		interplay: 24,
		rhythmPulse: 16,
		generatorLive: 44,
		seq: 24,
		generator: 40,
		drums: 16,
		envelope: 4,
		ahdsr: 18,
		drumKit: 16,
		drumMapper: 16,
		drumKitPro: 32
	});
	function createPricing(parts, prices = list) {
		const resaleRate = .5;
		function getPrice(id, config = {}) {
			const components = id === "rack" ? config.items : parts(id);
			if (components) return components.reduce((total, m) => total + price(m), 0);
			if (!Object.hasOwn(prices, id)) throw Error("Missing price " + id);
			if (id === "drums" || id === "drumKit" || id === "drumKitPro" || id === "drumMapper") {
				const n = config.lanes ?? config.inputs ?? 4;
				if (!Number.isInteger(n) || n < 1 || n > 8) throw RangeError("Channels");
				return prices[id] * n / 4;
			}
			if (id === "tapeDeck") return prices[id] + [
				0,
				0,
				0,
				4,
				4,
				8,
				12,
				16,
				24,
				12
			][config.shell ?? 0];
			const selector = /^(audio|phrase|note)(Selector|Output)$/.test(id);
			if (id !== "mix" && id !== "mixPro" && !selector) return prices[id];
			const n = config.outputs ?? config.inputs ?? 2;
			if (!Number.isInteger(n) || n < 2 || n > (selector ? 8 : 12)) throw RangeError("Port count");
			return prices[id] + (selector ? 2 : 4) * (n - 2);
		}
		function price(m) {
			return getPrice(m.type, m);
		}
		function resize(m, inputs) {
			const delta = getPrice(m.type, { inputs }) - price(m);
			return delta < 0 ? delta * resaleRate : delta;
		}
		return freeze({
			getPrice,
			price,
			resize,
			resale: (m) => price(m) * resaleRate
		});
	}
	// core/catalog.ts
	function createCatalog(d) {
		function summary(id) {
			const t = d.registry.get(id);
			return {
				id,
				maxPorts: t.maxPorts,
				outputSelector: t.outputSelector,
				name: t.label,
				description: t.desc,
				group: t.group,
				category: d.translate(t.group),
				icon: t.ic,
				tone: t.tone,
				assembly: !!t.assembly,
				capabilities: t.capabilities,
				price: d.pricing.getPrice(id)
			};
		}
		function get(id, count = 2) {
			const info = summary(id), parts = d.parts(id);
			const m = info.assembly ? null : d.build(id, count);
			const product = m ?? { type: id };
			const parameters = Object.entries(m?.p ?? {}).map(([k, v]) => ({
				...parameter(id, k, v),
				...k === "inputChoice" || k === "outputChoice" ? { choices: Array.from({ length: count }, (_, i) => i + 1) } : {},
				label: d.labels(k)
			}));
			return freeze({
				...info,
				price: d.pricing.price(product),
				resale: d.pricing.resale(product),
				parameters,
				parts: parts ?? [],
				ports: m ? d.ports(m) : [],
				state: m?.music,
				size: m ? d.dimensions(m) : null
			});
		}
		return freeze({
			get,
			summary,
			getAll: () => d.registry.ids.map(summary)
		});
	}
	exports.accepts = accepts;
	exports.channels = channels;
	exports.createCatalog = createCatalog;
	exports.createPricing = createPricing;
	exports.createRegistry = createRegistry;
	exports.exclusiveInput = exclusiveInput;
	exports.freeze = freeze;
	exports.isInteger = isInteger;
	exports.options = options;
	exports.outputPort = outputPort;
	exports.parameter = parameter;
	exports.portSignal = portSignal;
	exports.ranges = ranges;
	exports.shapes = shapes;
	return exports;
})({});
