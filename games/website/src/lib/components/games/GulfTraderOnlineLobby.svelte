<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import {
		OnlineGulfTraderGame,
		type OnlineGulfTraderOptions
	} from '$lib/games/gulf-trader/OnlineGulfTraderGame';
	import type { OnlineRoomSummary } from '$lib/games/gulf-trader/OnlineTypes';

	let {
		onEnter,
		onBack,
		onError
	}: {
		onEnter: (game: OnlineGulfTraderGame) => void;
		onBack: () => void;
		onError: (message: string) => void;
	} = $props();

	let rooms = $state<OnlineRoomSummary[]>([]);
	let inviteCode = $state('');
	let busy = $state(false);
	let error = $state('');
	let refreshTimer: ReturnType<typeof setInterval> | null = null;

	const joinableRooms = $derived(rooms.filter((room) => !room.publicExhibition));
	const watchableRooms = $derived(rooms.filter((room) => room.canWatch));

	async function refresh() {
		try {
			rooms = await OnlineGulfTraderGame.listRooms();
			error = '';
		} catch {
			error = 'خدمة الأونلاين غير متاحة حالياً. جرّب اللعب المحلي.';
		}
	}

	async function run(action: () => Promise<OnlineGulfTraderGame>) {
		if (busy) return;
		busy = true;
		error = '';
		try {
			const game = await action();
			onEnter(game);
		} catch (err) {
			const message = err instanceof Error ? err.message : 'تعذر الانضمام للغرفة.';
			error = message;
			onError(message);
		} finally {
			busy = false;
		}
	}

	function createRoom(publicLobby = false) {
		const options: OnlineGulfTraderOptions = { onError, publicLobby };
		void run(() => OnlineGulfTraderGame.create(() => undefined, options));
	}

	function joinByCode() {
		const options: OnlineGulfTraderOptions = { onError };
		void run(() => OnlineGulfTraderGame.joinByCode(inviteCode, 'player', () => undefined, options));
	}

	function watchByCode() {
		const options: OnlineGulfTraderOptions = { onError };
		void run(() => OnlineGulfTraderGame.joinByCode(inviteCode, 'spectator', () => undefined, options));
	}

	function openRoom(room: OnlineRoomSummary) {
		const options: OnlineGulfTraderOptions = { onError };
		void run(() => OnlineGulfTraderGame.openRoom(room, () => undefined, options));
	}

	onMount(() => {
		void refresh();
		refreshTimer = setInterval(() => void refresh(), 5000);
	});

	onDestroy(() => {
		if (refreshTimer) clearInterval(refreshTimer);
	});

	function status(room: OnlineRoomSummary): string {
		if (room.status === 'waiting') return 'بانتظار اللاعبين';
		if (room.status === 'playing') return `جارية · الجولة ${room.round}`;
		return 'انتهت';
	}
</script>

<div class="w-full max-w-lg flex flex-col gap-3" data-testid="online-lobby">
	<div class="flex justify-between items-center">
		<h3 class="font-bold text-sm" style="color: #F8FAFC;">اللعب عبر الإنترنت</h3>
		<div class="flex gap-2">
			<button type="button" class="px-3 py-1 rounded-lg text-xs" style="background: #2A3044; color: #F8FAFC;" onclick={refresh}>تحديث</button>
			<button type="button" class="px-3 py-1 rounded-lg text-xs" style="background: #2A3044; color: #F8FAFC;" onclick={onBack}>محلي</button>
		</div>
	</div>

	<div class="grid grid-cols-2 gap-2">
		<button
			type="button"
			data-online="create-public"
			class="px-3 py-3 rounded-xl font-bold text-sm disabled:opacity-40"
			style="background: #38BDF8; color: #171A26;"
			disabled={busy}
			onclick={() => createRoom(true)}
		>🌍 غرفة عامة</button>
		<button
			type="button"
			data-online="create"
			class="px-3 py-3 rounded-xl font-bold text-sm disabled:opacity-40"
			style="background: #FFD166; color: #171A26;"
			disabled={busy}
			onclick={() => createRoom(false)}
		>🔒 غرفة خاصة</button>
	</div>

	<div class="rounded-xl p-3" style="background: #222839;">
		<label for="gulf-invite" class="block text-xs font-bold mb-2" style="color: #F8FAFC;">لديك رمز دعوة؟</label>
		<div class="flex gap-2">
			<input
				id="gulf-invite"
				data-online="invite-code"
				class="flex-1 min-w-0 rounded-lg px-3 py-2 text-center font-mono uppercase tracking-widest"
				style="background: #171A26; color: #F8FAFC;"
				placeholder="ABC234"
				maxlength="6"
				autocomplete="off"
				bind:value={inviteCode}
				oninput={() => (inviteCode = inviteCode.toUpperCase().replace(/[^A-Z2-9]/g, ''))}
			/>
			<button type="button" data-online="join-code" class="px-3 py-2 rounded-lg text-xs font-bold disabled:opacity-40" style="background: #38BDF8; color: #171A26;" disabled={busy || inviteCode.length !== 6} onclick={joinByCode}>انضمام</button>
			<button type="button" data-online="watch-code" class="px-3 py-2 rounded-lg text-xs font-bold disabled:opacity-40" style="background: #A78BFA; color: #171A26;" disabled={busy || inviteCode.length !== 6} onclick={watchByCode}>مشاهدة</button>
		</div>
	</div>

	{#if error}
		<div role="alert" class="rounded-lg px-3 py-2 text-xs" style="background: #7F1D1D; color: #F8FAFC;">{error}</div>
	{/if}

	<div>
		<h4 class="text-xs font-bold mb-2" style="color: #9AA3B8;">الغرف المتاحة</h4>
		{#if joinableRooms.length === 0}
			<div class="text-xs text-center py-2" style="color: #9AA3B8;">لا توجد غرف متاحة حالياً.</div>
		{:else}
			<div class="space-y-2">
				{#each joinableRooms as room (room.roomId)}
					<div class="rounded-xl p-3 flex items-center justify-between gap-2" data-room-id={room.roomId} style="background: #222839;">
						<div class="text-xs" style="color: #F8FAFC;">
							<div class="font-bold">{room.publicLobby ? '🌍 عامة' : '🔒 خاصة'} · {room.mode === 'quick' ? '⚡ سريعة' : '🏆 كلاسيكية'} · {status(room)}</div>
							<div style="color: #9AA3B8;">{room.openSeats} مقاعد مفتوحة · 👁️ {room.spectatorCount}</div>
						</div>
						<button type="button" data-online="open-room" class="px-3 py-2 rounded-lg text-xs font-bold" style="background: #FFD166; color: #171A26;" onclick={() => openRoom(room)}>
							{room.joined ? 'دخول' : 'انضمام'}
						</button>
					</div>
				{/each}
			</div>
		{/if}
	</div>

	<div>
		<h4 class="text-xs font-bold mb-2" style="color: #9AA3B8;">مشاهدة مباريات</h4>
		{#if watchableRooms.length === 0}
			<div class="text-xs text-center py-2" style="color: #9AA3B8;">لا توجد مباريات متاحة للمشاهدة الآن.</div>
		{:else}
			<div class="space-y-2">
				{#each watchableRooms as room (room.roomId)}
					<div class="rounded-xl p-3 flex items-center justify-between gap-2" data-watch-room={room.roomId} style="background: #222839;">
						<div class="text-xs" style="color: #F8FAFC;">
							<div class="font-bold">{room.publicExhibition ? '🤖 مباراة استعراضية' : room.publicLobby ? '🌍 مباراة عامة' : '🔒 غرفة معروفة'} · {status(room)}</div>
							<div style="color: #9AA3B8;">👁️ {room.spectatorCount} مشاهدون</div>
						</div>
						<button type="button" data-online="watch-room" class="px-3 py-2 rounded-lg text-xs font-bold" style="background: #A78BFA; color: #171A26;" onclick={() => openRoom(room)}>مشاهدة</button>
					</div>
				{/each}
			</div>
		{/if}
	</div>
</div>
