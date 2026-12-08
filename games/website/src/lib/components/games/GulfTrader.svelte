<script lang="ts">
	// @ts-nocheck
	import { onMount, onDestroy } from 'svelte';
	import { GT_VISUAL } from '$lib/games/gulf-trader/VisualConfig';
	import {
		BOARD,
		PROPERTIES,
		PROPERTY_BY_ID,
		UPGRADE_TIERS,
		BOT_NAMES
	} from '$lib/games/gulf-trader/GulfTraderLogic';

	const V = GT_VISUAL;
	const C = V.palette;

	let game: any = $state(null);
	let gs: any = $state(null);
	let muted = $state(false);
	let dismissedCardId = $state<string | null>(null);
	let lobbyMode = $state<'local' | 'online' | 'onlineRoom'>('local');
	let OnlineLobbyComponent: any = $state(null);
	let onlineError = $state('');
	let spectatorsAllowed = $state(true);

	// Presentation-only motion: game rules and real positions stay synchronous.
	let displayedDice = $state<[number, number]>([1, 1]);
	let rollingDice = $state(false);
	let hasRolled = $state(false);
	let displayedPositions = $state<Record<number, number>>({});
	let diceFaceTimer: ReturnType<typeof setInterval> | null = null;
	let diceRevealTimer: ReturnType<typeof setTimeout> | null = null;
	let tokenTimer: ReturnType<typeof setInterval> | null = null;

	function animateDice(dice: [number, number]) {
		if (diceFaceTimer) clearInterval(diceFaceTimer);
		if (diceRevealTimer) clearTimeout(diceRevealTimer);
		rollingDice = true;
		hasRolled = true;
		diceFaceTimer = setInterval(() => {
			displayedDice = [1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)];
		}, V.timings.diceFaceMs);
		diceRevealTimer = setTimeout(() => {
			if (diceFaceTimer) clearInterval(diceFaceTimer);
			diceFaceTimer = null;
			diceRevealTimer = null;
			displayedDice = [...dice];
			rollingDice = false;
		}, V.timings.diceRollMs);
	}

	function startTokenChaser() {
		if (tokenTimer) return;
		tokenTimer = setInterval(() => {
			let moving = false;
			for (const p of gs?.players ?? []) {
				const shown = displayedPositions[p.seat] ?? p.position;
				if (shown !== p.position) {
					displayedPositions[p.seat] = (shown + 1) % BOARD.length;
					moving = true;
				}
			}
			if (!moving && tokenTimer) {
				clearInterval(tokenTimer);
				tokenTimer = null;
			}
		}, V.timings.tokenHopMs);
	}

	function syncTokenPositions(state: any) {
		for (const p of state.players ?? []) {
			if (displayedPositions[p.seat] === undefined) displayedPositions[p.seat] = p.position;
		}
		startTokenChaser();
	}

	function clearAnimationTimers() {
		if (diceFaceTimer) clearInterval(diceFaceTimer);
		if (diceRevealTimer) clearTimeout(diceRevealTimer);
		if (tokenTimer) clearInterval(tokenTimer);
		diceFaceTimer = null;
		diceRevealTimer = null;
		tokenTimer = null;
	}

	// ------------------------------------------------------------------ layout
	// 28 spaces around the edge of an 8x8 grid (GDD §9.0 flat top-down board).
	function tilePos(i: number): { row: number; col: number } {
		if (i <= 7) return { row: 8, col: i + 1 };
		if (i <= 14) return { row: 8 - (i - 7), col: 8 };
		if (i <= 21) return { row: 1, col: 8 - (i - 14) };
		return { row: i - 20, col: 1 };
	}

	const tileStyles = BOARD.map((space, i) => {
		const { row, col } = tilePos(i);
		return `grid-row: ${row}; grid-column: ${col};`;
	});

	function tileColor(space: any): string {
		if (space.kind === 'property') {
			const fam = PROPERTY_BY_ID[space.propertyId].family;
			return C[fam];
		}
		return C[space.kind] ?? C.tileDefault;
	}

	function tileForeground(space: any): string {
		if (space.kind === 'property') {
			const fam = PROPERTY_BY_ID[space.propertyId].family;
			return ['pearl', 'frankincense', 'sea'].includes(fam) ? C.tileText : '#171A26';
		}
		return ['port', 'jail', 'goToJail', 'fee'].includes(space.kind) ? C.tileText : '#171A26';
	}

	function tileIcon(space: any): string {
		switch (space.kind) {
			case 'port': return '⚓';
			case 'card': return space.deck === 'opportunity' ? '🎴' : '🤝';
			case 'jail': return '🔒';
			case 'goToJail': return '🚓';
			case 'oasisRest': return '🌴';
			case 'fee': return '🧾';
			default: {
				const fam = PROPERTY_BY_ID[space.propertyId].family;
				return {
					pearl: '🦪', harbor: '⛵', oasis: '🌴', caravan: '🐪',
					frankincense: '🪵', incense: '💨', fort: '🏰', sea: '⚓'
				}[fam];
			}
		}
	}

	// ---------------------------------------------------------------- derived
	const players = $derived(gs?.players ?? []);
	const phase = $derived(gs?.phase ?? 'lobby');
	const onlineRoom = $derived(lobbyMode === 'onlineRoom');
	const isSpectator = $derived(onlineRoom && game?.isSpectator === true);
	const canConfigureLobby = $derived(!onlineRoom || game?.isHost === true);
	const current = $derived(players.find((p: any) => p.seat === gs?.currentSeat));
	const isHumanTurn = $derived(current && !current.isBot && !isSpectator);
	const pendingProp = $derived(gs?.pendingPurchase ? PROPERTY_BY_ID[gs.pendingPurchase] : null);
	const visibleCard = $derived(
		gs?.lastCard && gs.lastCard.id !== dismissedCardId ? gs.lastCard : null
	);

	function playersOnTile(index: number): any[] {
		return players.filter(
			(p: any) => !p.eliminated && (displayedPositions[p.seat] ?? p.position) === index
		);
	}

	function ownerOf(propId: string): number | undefined {
		return gs?.owners?.[propId];
	}

	function upgradeTier(propId: string): number {
		const owner = ownerOf(propId);
		if (owner === undefined) return 0;
		const p = players.find((pl: any) => pl.seat === owner);
		return p?.upgrades?.[propId] ?? 0;
	}

	function playerColor(seat: number): string {
		return V.players[seat] ?? '#fff';
	}

	// Full-family properties offered in the end-of-turn building panel.
	const buildOptions = $derived(() => {
		if (!gs || phase !== 'awaitEndTurn' || !current || current.isBot || isSpectator) return [];
		return current.properties
			.filter((id: string) => {
				const prop = PROPERTY_BY_ID[id];
				const tier = current.upgrades[id] ?? 0;
				if (tier >= 3) return false;
				return PROPERTIES.filter((p: any) => p.family === prop.family).every(
					(p: any) => gs.owners[p.id] === current.seat
				);
			})
			.map((id: string) => {
				const tier = current.upgrades[id] ?? 0;
				return { id, tier, upgrade: UPGRADE_TIERS[tier] };
			});
	});

	// Auction helpers
	const auction = $derived(gs?.auction);
	const auctionBidder = $derived(
		auction ? players.find((p: any) => p.seat === auction.order[auction.pointer]) : null
	);
	const auctionProp = $derived(auction ? PROPERTY_BY_ID[auction.propertyId] : null);

	// Result helpers
	const winners = $derived(gs?.winners ?? []);
	function netWorth(p: any): number {
		let worth = p.money;
		for (const id of p.properties) {
			worth += PROPERTY_BY_ID[id].price;
			const tier = p.upgrades[id] ?? 0;
			for (let t = 0; t < tier; t++) worth += UPGRADE_TIERS[t].cost;
		}
		return worth;
	}

	// ------------------------------------------------------------------ lobby
	const seats = $derived(gs?.lobbySeats ?? []);
	const activeSeats = $derived(
		seats.filter((s: any) => s.kind === 'human' || s.kind === 'bot').length
	);

	function seatLabel(seat: any): string {
		if (seat.kind === 'human') return seat.nickname;
		if (seat.kind === 'bot') return `${BOT_NAMES[seat.personality]} 🤖`;
		if (seat.kind === 'open') return 'مقعد مفتوح';
		return 'مغلق';
	}

	// ----------------------------------------------------------------- actions
	let GameClass: any = null;

	function newGame() {
		game?.dispose();
		clearAnimationTimers();
		displayedPositions = {};
		displayedDice = [1, 1];
		rollingDice = false;
		hasRolled = false;
		game = new GameClass(
			(s: any) => {
				gs = s;
				syncTokenPositions(s);
			},
			{
				onEvent: (e: any) => {
					if (e.type === 'roll') animateDice(e.dice);
				}
			}
		);
		game.setMuted(muted);
	}

	async function showOnlineLobby() {
		onlineError = '';
		lobbyMode = 'online';
		if (!OnlineLobbyComponent) {
			const module = await import('$lib/components/games/GulfTraderOnlineLobby.svelte');
			OnlineLobbyComponent = module.default;
		}
	}

	function enterOnlineGame(onlineGame: any) {
		game?.dispose();
		clearAnimationTimers();
		displayedPositions = {};
		game = onlineGame;
		lobbyMode = 'onlineRoom';
		game.setOnChange((s: any) => {
			gs = s;
			syncTokenPositions(s);
		});
		game.setMuted(muted);
	}

	function leaveOnlineRoom() {
		newGame();
		void showOnlineLobby();
	}

	onMount(async () => {
		const module = await import('$lib/games/gulf-trader/GulfTraderGame');
		GameClass = module.GulfTraderGame;
		muted = localStorage.getItem('gulf-trader-muted') === '1';
		newGame();
	});

	onDestroy(() => {
		clearAnimationTimers();
		game?.dispose();
	});

	export function toggleMute() {
		muted = !muted;
		localStorage.setItem('gulf-trader-muted', muted ? '1' : '0');
		game?.setMuted(muted);
	}

	export function isMuted() {
		return muted;
	}
</script>

<div class="absolute inset-0 flex flex-col overflow-hidden" style="background: {C.backdrop};">
	{#if !gs}
		<div class="flex-1 flex items-center justify-center text-4xl">🐪</div>

	<!-- ============================================================ LOBBY -->
	{:else if phase === 'lobby'}
		<div class="flex-1 overflow-y-auto flex flex-col items-center justify-center gap-5 p-4">
			<div class="text-center">
				<div class="text-6xl mb-2">🐪</div>
				<h2 class="text-2xl md:text-3xl font-bold" style="color: {C.tileText};">تاجر الخليج</h2>
				<p class="text-sm mt-1" style="color: {C.tileMuted};">اشترِ، طوّر، واجمع الرسوم — وكن أغنى تاجر!</p>
			</div>

			{#if lobbyMode === 'online'}
				<OnlineLobbyComponent
					onEnter={enterOnlineGame}
					onBack={() => (lobbyMode = 'local')}
					onError={(message: string) => (onlineError = message)}
				/>
			{:else}
				<div class="flex flex-wrap justify-center gap-2">
					{#if onlineRoom}
						<span class="px-3 py-2 rounded-xl text-xs font-bold" style="background: {C.panel}; color: {C.gold};">
							🌍 دعوة: <span data-testid="invite-code">{game.roomInviteCode}</span>
						</span>
						<button type="button" data-online="leave-room" class="px-3 py-2 rounded-xl text-xs" style="background: {C.panel}; color: {C.tileText};" onclick={leaveOnlineRoom}>الغرف</button>
					{:else}
						<button type="button" data-lobby="online" class="px-4 py-2 rounded-xl font-bold text-sm" style="background: {C.card}; color: #171A26;" onclick={showOnlineLobby}>🌍 اللعب والمشاهدة أونلاين</button>
					{/if}
				</div>

			<!-- Mode toggle -->
			<div class="flex gap-2 p-1 rounded-2xl" style="background: {C.panel};">
				<button
					type="button"
					class="px-4 py-2 rounded-xl font-bold text-sm transition-colors disabled:opacity-40"
					style="background: {gs.mode === 'quick' ? C.gold : 'transparent'}; color: {gs.mode === 'quick' ? '#171A26' : C.tileMuted};"
					disabled={!canConfigureLobby}
					onclick={() => game.setMode('quick')}
				>
					⚡ سريعة (١٢ جولة)
				</button>
				<button
					type="button"
					class="px-4 py-2 rounded-xl font-bold text-sm transition-colors disabled:opacity-40"
					style="background: {gs.mode === 'classic' ? C.gold : 'transparent'}; color: {gs.mode === 'classic' ? '#171A26' : C.tileMuted};"
					disabled={!canConfigureLobby}
					onclick={() => game.setMode('classic')}
				>
					🏆 كلاسيكية (حتى الإفلاس)
				</button>
			</div>

			<!-- Seats -->
			<div class="grid grid-cols-2 gap-3 w-full max-w-md">
				{#each seats as seat, i}
					<button
						type="button"
						data-seat={i}
						class="rounded-2xl p-4 flex flex-col items-center gap-1 border-2 transition-transform active:scale-95 min-h-[88px]"
						style="background: {C.panel}; border-color: {seat.kind === 'open' ? C.tileMuted : playerColor(i)}; opacity: {seat.kind === 'closed' ? 0.4 : 1};"
						disabled={i === 0 || !canConfigureLobby}
						onclick={() => game.cycleSeat(i)}
					>
						<span class="text-2xl">
							{seat.kind === 'human' ? V.tokens[seat.token] : seat.kind === 'bot' ? '🤖' : seat.kind === 'open' ? '➕' : '🚫'}
						</span>
						<span class="font-bold text-sm" style="color: {C.tileText};">{seatLabel(seat)}</span>
						{#if i > 0 && canConfigureLobby}
							<span class="text-[10px]" style="color: {C.tileMuted};">اضغط للتغيير</span>
						{/if}
					</button>
				{/each}
			</div>

			<button
				type="button"
				data-action="start-match"
				class="px-8 py-3 rounded-2xl font-bold text-lg transition-transform active:scale-95 disabled:opacity-40"
				style="background: {C.gold}; color: #171A26;"
				disabled={activeSeats < 2 || !canConfigureLobby}
				onclick={() => game.startMatch()}
			>
				🎲 ابدأ اللعبة
			</button>
			{#if onlineRoom && canConfigureLobby}
				<button
					type="button"
					data-online="toggle-spectators"
					class="px-3 py-1.5 rounded-xl text-xs"
					style="background: {C.panel}; color: {C.tileText};"
					onclick={() => {
						spectatorsAllowed = !spectatorsAllowed;
						game.setSpectators(spectatorsAllowed);
					}}
				>👁️ السماح بالمشاهدة: {spectatorsAllowed ? 'نعم' : 'لا'}</button>
			{/if}
		{/if}
		{#if onlineRoom && isSpectator}
			<div class="text-xs" style="color: {C.tileMuted};">👁️ أنت تشاهد هذه الغرفة فقط.</div>
		{/if}
		{#if onlineError}
			<div role="alert" class="text-xs text-center" style="color: #FCA5A5;">{onlineError}</div>
		{/if}
		</div>

	<!-- ============================================================ BOARD -->
	{:else}
		<div class="flex-1 min-h-0 flex items-center justify-center p-2">
			<div
				class="grid gap-1 w-full max-w-[min(96vw,78vh)] aspect-square rounded-2xl p-1.5"
				style="background: {C.boardWell}; grid-template-rows: repeat(8, 1fr); grid-template-columns: repeat(8, 1fr);"
			>
				<!-- Center stage -->
				<div
					class="relative rounded-xl flex flex-col items-center justify-center gap-1 p-2 overflow-hidden"
					style="grid-row: 2 / 8; grid-column: 2 / 8; background: {C.panel};"
				>
					{#if phase === 'over'}
						<!-- Result card -->
						<div class="text-4xl mb-1">🏆</div>
						<div class="font-bold text-lg text-center" style="color: {C.gold};">
							{winners.map((w: number) => players.find((p: any) => p.seat === w)?.nickname).join('، ')} فاز!
						</div>
						<div class="text-xs space-y-0.5 mt-1" style="color: {C.tileMuted};">
							{#each players as p}
								<div>{p.nickname}: {netWorth(p)} ريال {p.eliminated ? '💸' : ''}</div>
							{/each}
						</div>
						<button
							type="button"
							data-action="back-to-lobby"
							class="mt-2 px-5 py-2 rounded-xl font-bold text-sm"
							style="background: {C.gold}; color: #171A26;"
							disabled={isSpectator || (onlineRoom && !canConfigureLobby)}
							onclick={() => game.backToLobby()}
						>
							🔄 العب مجدداً
						</button>
					{:else}
						<!-- Round + current player -->
						<div class="text-[10px] font-bold" style="color: {C.tileMuted};">
							{#if gs.maxRounds > 0}الجولة {Math.min(gs.round, gs.maxRounds)} / {gs.maxRounds}{:else}الجولة {gs.round}{/if}
						</div>
						<div class="flex items-center gap-1.5">
							<span class="w-3 h-3 rounded-full" style="background: {playerColor(current?.seat ?? 0)};"></span>
							<span class="font-bold text-sm" style="color: {C.tileText};">{current?.nickname}</span>
							{#if current?.isBot}<span class="text-xs">🤖</span>{/if}
						</div>
						{#if isSpectator}
							<div data-testid="spectator-mode" class="text-[10px] font-bold" style="color: {C.card};">👁️ مشاهدة مباشرة</div>
						{/if}

						<!-- Dice -->
						<div class="flex gap-2 my-1" data-testid="dice" data-rolling={rollingDice}>
							{#each displayedDice as d}
								<span
									class="dice-cube w-9 h-9 rounded-lg flex items-center justify-center text-lg font-bold"
									class:rolling={rollingDice}
									class:settled={hasRolled && !rollingDice}
									style="background: {C.tileText}; color: #171A26; --dice-settle-ms: {V.timings.diceSettleMs}ms;"
								>{['⚀','⚁','⚂','⚃','⚄','⚅'][d - 1]}</span>
							{/each}
						</div>

						<!-- Actions -->
						{#if phase === 'awaitRoll' && isHumanTurn}
							<button
								type="button"
								data-action="roll"
								class="px-6 py-2.5 rounded-xl font-bold transition-transform active:scale-95"
								style="background: {C.gold}; color: #171A26;"
								disabled={rollingDice}
								onclick={() => game.rollDice()}
							>🎲 ارمِ النرد</button>
						{:else if phase === 'awaitPurchase' && isHumanTurn && pendingProp}
							<div class="text-center">
								<div class="font-bold text-sm" style="color: {C.tileText};">{pendingProp.nameAr}</div>
								<div class="text-xs mb-1" style="color: {C.tileMuted};">السعر: {pendingProp.price} · الرسوم: {pendingProp.baseFee}</div>
								<div class="flex gap-2 justify-center">
									<button
										type="button"
										data-action="buy"
										class="px-4 py-2 rounded-xl font-bold text-sm"
										style="background: {C.oasis}; color: #171A26;"
										disabled={current.money < pendingProp.price}
										onclick={() => game.purchaseProperty()}
									>شراء</button>
									<button
										type="button"
										data-action="skip"
										class="px-4 py-2 rounded-xl font-bold text-sm"
										style="background: {C.tileDefault}; color: {C.tileText};"
										onclick={() => game.skipPurchase()}
									>تخطي</button>
								</div>
							</div>
						{:else if phase === 'auction' && auction && auctionProp}
							<div class="text-center w-full px-1">
								<div class="font-bold text-sm" style="color: {C.gold};">🔨 مزاد: {auctionProp.nameAr}</div>
								<div class="text-xs mb-1" style="color: {C.tileMuted};">
									أعلى مزايدة: {auction.currentBid} {auction.currentBidder >= 0 ? `(${players.find((p: any) => p.seat === auction.currentBidder)?.nickname})` : ''}
								</div>
								{#if auctionBidder && !auctionBidder.isBot}
									<div class="text-xs font-bold mb-1" style="color: {C.tileText};">دور {auctionBidder.nickname}</div>
									<div class="flex gap-1.5 justify-center">
										<button
											type="button"
											data-action="bid"
											class="px-3 py-1.5 rounded-xl font-bold text-xs"
											style="background: {C.gold}; color: #171A26;"
											disabled={auctionBidder.money <= auction.currentBid}
											onclick={() => game.placeBid(auction.currentBid + 10)}
										>+10</button>
										<button
											type="button"
											class="px-3 py-1.5 rounded-xl font-bold text-xs"
											style="background: {C.gold}; color: #171A26;"
											disabled={auctionBidder.money < auction.currentBid + 50}
											onclick={() => game.placeBid(auction.currentBid + 50)}
										>+50</button>
										<button
											type="button"
											data-action="pass"
											class="px-3 py-1.5 rounded-xl font-bold text-xs"
											style="background: {C.tileDefault}; color: {C.tileText};"
											onclick={() => game.passBid()}
										>تمرير</button>
									</div>
								{:else}
									<div class="text-xs" style="color: {C.tileMuted};">{auctionBidder?.nickname} يفكر… 🤖</div>
								{/if}
							</div>
						{:else if phase === 'awaitEndTurn' && isHumanTurn}
							{#if buildOptions().length > 0}
								<div class="w-full rounded-lg p-1.5" data-testid="build-panel" style="background: {C.boardWell};">
									<div class="text-[10px] font-bold mb-1" style="color: {C.gold};">🏗️ البناء — عائلة مكتملة</div>
									<div class="flex flex-wrap gap-1 justify-center">
										{#each buildOptions() as option}
											<button
												type="button"
												data-action="upgrade"
												data-property={option.id}
												class="px-2.5 py-1.5 rounded-lg font-bold text-[10px] disabled:opacity-40"
												style="background: {C.gold}; color: #171A26;"
												disabled={current.money < option.upgrade.cost}
												title={current.money < option.upgrade.cost ? 'الرصيد غير كافٍ' : `ابنِ ${option.upgrade.nameAr}`}
												onclick={() => game.upgradeProperty(option.id)}
											>
												{V.upgradeIcons[option.tier + 1]} {option.upgrade.nameAr} · {PROPERTY_BY_ID[option.id].nameAr} ({option.upgrade.cost})
											</button>
										{/each}
									</div>
								</div>
							{/if}
							<button
								type="button"
								data-action="end-turn"
								class="px-5 py-2 rounded-xl font-bold text-sm"
								style="background: {C.fort}; color: #171A26;"
								onclick={() => game.endTurn()}
							>إنهاء الدور ⬅️</button>
						{:else}
							<div class="text-xs" style="color: {C.tileMuted};">…</div>
						{/if}

						<!-- Card popup -->
						{#if visibleCard}
							<button
								type="button"
								data-testid="majlis-card"
								class="absolute rounded-2xl p-4 max-w-[220px] text-center shadow-2xl z-10"
								style="background: {C.card}; color: #171A26; top: 50%; left: 50%; transform: translate(-50%, -50%);"
								onclick={() => (dismissedCardId = visibleCard.id)}
							>
								<div class="text-3xl mb-1">{visibleCard.deck === 'opportunity' ? '🎴' : '🤝'}</div>
								<div class="font-bold text-sm">{visibleCard.textAr}</div>
								<div class="text-[10px] mt-1 opacity-70">اضغط للإغلاق</div>
							</button>
						{/if}

						<!-- Feed -->
						<div class="w-full mt-1 space-y-0.5 overflow-hidden">
							{#each gs.feed.slice(0, 3) as line}
								<div class="text-[10px] text-center truncate" style="color: {C.tileMuted};">{line}</div>
							{/each}
						</div>
					{/if}
				</div>

				<!-- Tiles -->
				{#each BOARD as space, i}
					{@const owner = space.kind === 'property' ? ownerOf(space.propertyId) : undefined}
					{@const ownerPlayer = owner !== undefined ? players.find((p: any) => p.seat === owner) : null}
					{@const tier = space.kind === 'property' ? upgradeTier(space.propertyId) : 0}
					<div
						data-tile={i}
						data-owner={owner}
						class="relative rounded-md flex flex-col items-center justify-center overflow-hidden"
						style="{tileStyles[i]} background: {tileColor(space)}; {owner !== undefined ? `box-shadow: inset 0 0 0 4px ${playerColor(owner)};` : ''}"
					>
						<span class="text-[clamp(10px,1.8vh,18px)] leading-none">{tileIcon(space)}</span>
						<span class="text-[clamp(5px,0.9vh,9px)] font-bold leading-tight text-center px-0.5 truncate w-full" style="color: {tileForeground(space)};">
							{space.nameAr}
						</span>
						{#if space.kind === 'property'}
							<span class="text-[clamp(5px,0.9vh,9px)] font-bold leading-none" style="color: {tileForeground(space)};">
								{PROPERTY_BY_ID[space.propertyId].price}
							</span>
						{:else if space.kind === 'fee'}
							<span class="text-[clamp(5px,0.9vh,9px)] font-bold leading-none" style="color: {tileForeground(space)};">−{space.feeAmount}</span>
						{/if}
						{#if ownerPlayer}
							<span
								class="absolute top-0 right-0 w-[clamp(13px,2.1vh,21px)] h-[clamp(13px,2.1vh,21px)] rounded-bl-md border-b-2 border-l-2 flex items-center justify-center text-[clamp(7px,1.2vh,12px)]"
								style="background: {playerColor(owner)}; border-color: #171A26;"
								title={`مملوك لـ ${ownerPlayer.nickname}`}
								data-testid="owner-badge"
							>{V.tokens[ownerPlayer.token]}</span>
						{/if}
						{#if tier > 0}
							<span class="absolute top-0 left-0 text-[clamp(8px,1.3vh,13px)] leading-none">{V.upgradeIcons[tier]}</span>
						{/if}
						<!-- Tokens -->
						<div class="absolute bottom-0 right-0 flex">
							{#each playersOnTile(i) as p (p.seat)}
								<span
									class="board-token inline-block w-[clamp(8px,1.6vh,16px)] h-[clamp(8px,1.6vh,16px)] rounded-full border text-[clamp(6px,1.1vh,11px)] leading-none flex items-center justify-center"
									style="background: {playerColor(p.seat)}; border-color: #171A26; --token-hop-ms: {V.timings.tokenHopMs}ms;"
									title={p.nickname}
								>{V.tokens[p.token]}</span>
							{/each}
						</div>
					</div>
				{/each}
			</div>
		</div>

		<!-- Player panels -->
		<div class="flex justify-center gap-2 p-2 flex-wrap" data-testid="player-panels">
			{#each players as p}
				<div
					class="rounded-xl px-3 py-1.5 flex items-center gap-2 border-2"
					style="background: {C.panel}; border-color: {p.seat === gs.currentSeat && phase !== 'over' ? playerColor(p.seat) : 'transparent'}; opacity: {p.eliminated ? 0.45 : 1};"
				>
					<span class="text-lg">{V.tokens[p.token]}</span>
					<div class="leading-tight">
						<div class="text-xs font-bold" style="color: {C.tileText};">{p.nickname} {p.isBot ? '🤖' : ''}</div>
						<div class="text-[11px] font-bold" style="color: {C.gold};">{p.money} ريال · {p.properties.length} 🏠</div>
						{#if p.properties.length > 0}
							<div class="flex gap-1 mt-1 max-w-36 flex-wrap" aria-label={`عقارات ${p.nickname}`}>
								{#each p.properties as id}
									<span
										class="w-4 h-4 rounded-sm flex items-center justify-center text-[9px]"
										style="background: {C[PROPERTY_BY_ID[id].family]};"
										title={PROPERTY_BY_ID[id].nameAr}
										data-owner-chip={id}
									>{p.upgrades[id] > 0 ? V.upgradeIcons[p.upgrades[id]] : ''}</span>
								{/each}
							</div>
						{/if}
					</div>
					{#if p.skipTurns > 0}<span title="في السجن">🔒</span>{/if}
					{#if p.eliminated}<span title="أفلس">💸</span>{/if}
				</div>
			{/each}
		</div>
	{/if}
</div>

<style>
	.dice-cube {
		transform-origin: center;
		will-change: transform;
	}

	.dice-cube.rolling {
		animation: dice-tumble 140ms linear infinite;
	}

	.dice-cube.settled {
		animation: dice-settle var(--dice-settle-ms) cubic-bezier(0.2, 0.9, 0.3, 1.35) both;
	}

	.board-token {
		animation: token-hop var(--token-hop-ms) ease-out both;
	}

	@keyframes dice-tumble {
		0% { transform: translateY(0) rotate(0deg) scale(1); }
		25% { transform: translateY(-5px) rotate(35deg) scale(1.08); }
		50% { transform: translateY(1px) rotate(75deg) scale(0.94); }
		75% { transform: translateY(-4px) rotate(115deg) scale(1.06); }
		100% { transform: translateY(0) rotate(150deg) scale(1); }
	}

	@keyframes dice-settle {
		0% { transform: translateY(-6px) rotate(12deg) scale(1.12); }
		65% { transform: translateY(1px) rotate(0deg) scale(0.94); }
		100% { transform: translateY(0) rotate(0deg) scale(1); }
	}

	@keyframes token-hop {
		0% { transform: translateY(3px) scale(0.9); }
		55% { transform: translateY(-6px) scale(1.08); }
		100% { transform: translateY(0) scale(1); }
	}

	@media (prefers-reduced-motion: reduce) {
		.dice-cube.rolling,
		.dice-cube.settled,
		.board-token {
			animation-duration: 1ms;
		}
	}
</style>
