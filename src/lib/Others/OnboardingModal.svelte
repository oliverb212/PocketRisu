<script lang="ts">
    import { tick, untrack } from "svelte";
    import { CheckIcon, CompassIcon, XIcon } from "@lucide/svelte";
    import { language } from "src/lang";
    import { DBState, ReloadGUIPointer, selectedCharID } from "src/ts/stores.svelte";
    import type { character, Chat, OnboardingQuestion } from "src/ts/storage/database.svelte";
    import {
        applyOnboardingAnswers,
        getActiveOnboarding,
        getOptionValue,
        isQuestionAnswered,
        onboardingActionAttr,
        onboardingVarModeAttr,
        onboardingVarNameAttr,
        onboardingVarValueAttr,
        parseMultipleValue,
        readFormAnswers,
        readOnboardingVar,
        toggleMultipleValue,
    } from "src/ts/onboarding";
    import { parseOnboardingHTML } from "src/ts/parser/parser.svelte";
    import { setChatVarOf } from "src/ts/parser/chatVar.svelte";
    import Button from "../UI/GUI/Button.svelte";
    import TextInput from "../UI/GUI/TextInput.svelte";

    interface Props {
        preview?: boolean;
        onclose?: () => void;
    }

    let { preview = false, onclose }: Props = $props();
    const char = $derived(DBState.db.characters[$selectedCharID] as character);
    const onboarding = $derived(preview ? char?.onboarding : getActiveOnboarding(char));
    const chat = $derived(char?.chats?.[char.chatPage] as Chat | undefined);
    const questions = $derived(onboarding?.questions?.filter((question) => question.varName) ?? []);
    const fullCustom = $derived(onboarding?.mode === "html" && !!onboarding.fullCustomHTML);
    const missingRequired = $derived(
        onboarding?.mode === "form" && questions.some((question) =>
            question.required && !isQuestionAnswered(question, answers)
        )
    );

    let answers: Record<string, string> = $state({});
    let renderedHTML = $state("");
    let htmlContainer: HTMLDivElement | undefined = $state();
    let scrollContainer: HTMLDivElement | undefined = $state();
    let showRequiredError = $state(false);
    let hasCustomCloseAction = $state(false);
    let renderSeq = 0;

    $effect(() => {
        if (!onboarding || !chat) return;
        const mode = onboarding.mode;
        const html = onboarding.html ?? "";
        const currentQuestions = questions;
        untrack(() => {
            answers = preview ? {} : readFormAnswers(chat, currentQuestions, char.defaultVariables);
            if (mode === "html") void renderHTML(html);
        });
    });

    async function renderHTML(html: string) {
        const seq = ++renderSeq;
        const savedScrollTop = scrollContainer?.scrollTop ?? 0;
        const nextHTML = await parseOnboardingHTML(html, char, char.chatPage);
        if (seq !== renderSeq) return;
        renderedHTML = nextHTML;
        await tick();
        if (seq !== renderSeq) return;
        syncHTMLState(true);
        hasCustomCloseAction = !!Array.from(htmlContainer?.querySelectorAll(`[${onboardingActionAttr}]`) ?? [])
            .some((el) => ["done", "close", "skip"].includes(
                el.getAttribute(onboardingActionAttr)?.toLowerCase() ?? ""
            ));
        if (scrollContainer) scrollContainer.scrollTop = savedScrollTop;
    }

    function getBoundElements(): HTMLElement[] {
        return htmlContainer
            ? Array.from(htmlContainer.querySelectorAll<HTMLElement>(`[${onboardingVarNameAttr}]`))
            : [];
    }

    function isFormControl(el: Element): el is HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement {
        return el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement;
    }

    function getCurrentValue(varName: string): string | undefined {
        if (preview) return varName in answers ? answers[varName] : undefined;
        return chat ? readOnboardingVar(chat, varName, char.defaultVariables) : undefined;
    }

    function writeHTMLVar(varName: string, value: string) {
        answers[varName] = value;
        if (!preview && chat) setChatVarOf(chat, varName, value);
    }

    function syncHTMLState(fillInputs: boolean) {
        for (const el of getBoundElements()) {
            const varName = el.getAttribute(onboardingVarNameAttr);
            if (!varName) continue;
            const current = getCurrentValue(varName);
            if (isFormControl(el)) {
                if (!fillInputs || current === undefined) continue;
                if (el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio")) {
                    const onValue = el.getAttribute(onboardingVarValueAttr) ?? (el.type === "checkbox" ? "1" : el.value);
                    el.checked = current === onValue;
                } else {
                    el.value = current;
                }
                continue;
            }
            const targetValue = el.getAttribute(onboardingVarValueAttr) ?? "";
            const toggle = el.getAttribute(onboardingVarModeAttr) === "toggle";
            const selected = current !== undefined && (
                toggle ? parseMultipleValue(current).includes(targetValue) : current === targetValue
            );
            el.classList.toggle("x-risu-selected", selected);
        }
    }

    function finish() {
        if (missingRequired) {
            showRequiredError = true;
            return;
        }
        if (!preview && chat) {
            if (onboarding?.mode === "html") chat.onboardingDone = true;
            else applyOnboardingAnswers(chat, $state.snapshot(answers));
            ReloadGUIPointer.update((value) => value + 1);
        }
        close();
    }

    function skip() {
        if (!preview && chat) {
            chat.onboardingDone = true;
            ReloadGUIPointer.update((value) => value + 1);
        }
        close();
    }

    function close() {
        if (onclose) onclose();
    }

    function onHTMLClick(event: MouseEvent) {
        const target = event.target as Element | null;
        const varTarget = target?.closest?.(`[${onboardingVarNameAttr}]`);
        const actionTarget = target?.closest?.(`[${onboardingActionAttr}]`);
        let updatedVar = false;
        if (varTarget && htmlContainer?.contains(varTarget) && !isFormControl(varTarget)) {
            const varName = varTarget.getAttribute(onboardingVarNameAttr);
            if (varName) {
                const value = varTarget.getAttribute(onboardingVarValueAttr) ?? "";
                const nextValue = varTarget.getAttribute(onboardingVarModeAttr) === "toggle"
                    ? toggleMultipleValue(getCurrentValue(varName), value)
                    : value;
                writeHTMLVar(varName, nextValue);
                updatedVar = true;
            }
        }
        if (actionTarget && htmlContainer?.contains(actionTarget)) {
            const action = actionTarget.getAttribute(onboardingActionAttr)?.toLowerCase();
            if (action === "done") {
                event.preventDefault();
                finish();
                return;
            }
            if (action === "skip") {
                event.preventDefault();
                skip();
                return;
            }
            if (action === "close") {
                event.preventDefault();
                close();
                return;
            }
        }
        if (updatedVar) {
            if (!preview) ReloadGUIPointer.update((value) => value + 1);
            syncHTMLState(false);
            void renderHTML(onboarding?.html ?? "");
        }
    }

    function applyHTMLControl(target: Element): boolean {
        if (!isFormControl(target) || !target.hasAttribute(onboardingVarNameAttr)) return false;
        const varName = target.getAttribute(onboardingVarNameAttr);
        if (!varName) return false;
        const fixedValue = target.getAttribute(onboardingVarValueAttr);
        if (target instanceof HTMLInputElement && target.type === "checkbox") {
            writeHTMLVar(varName, target.checked ? (fixedValue ?? "1") : "0");
        } else if (target instanceof HTMLInputElement && target.type === "radio") {
            if (target.checked) writeHTMLVar(varName, fixedValue ?? target.value);
        } else {
            writeHTMLVar(varName, target.value);
        }
        return true;
    }

    function onHTMLInput(event: Event) {
        if (applyHTMLControl(event.target as Element)) syncHTMLState(false);
    }

    function onHTMLChange(event: Event) {
        if (!applyHTMLControl(event.target as Element)) return;
        if (!preview) ReloadGUIPointer.update((value) => value + 1);
        syncHTMLState(false);
        void renderHTML(onboarding?.html ?? "");
    }

    function selectSingle(question: OnboardingQuestion, value: string) {
        answers[question.varName] = value;
    }

    function toggleMultiple(question: OnboardingQuestion, value: string) {
        answers[question.varName] = toggleMultipleValue(answers[question.varName], value);
    }
</script>

<svelte:window onkeydown={(event) => { if (event.key === "Escape") close(); }} />

{#snippet choice(selected: boolean, multiple: boolean, label: string, onclick: () => void)}
    <button
        type="button"
        class="flex w-full items-center gap-3 rounded-md border px-3 py-2.5 text-left transition-colors {selected
            ? 'border-borderc bg-selected text-textcolor'
            : 'border-darkborderc bg-textcolor/5 text-textcolor/80 hover:bg-textcolor/10'}"
        role={multiple ? "checkbox" : "radio"}
        aria-checked={selected}
        {onclick}
    >
        <span class="flex h-4 w-4 shrink-0 items-center justify-center border {multiple ? 'rounded-sm' : 'rounded-full'} {selected ? 'border-textcolor bg-textcolor text-bgcolor' : 'border-textcolor/40'}">
            {#if selected}
                {#if multiple}<CheckIcon size={12} strokeWidth={3} />{:else}<span class="h-1.5 w-1.5 rounded-full bg-bgcolor"></span>{/if}
            {/if}
        </span>
        <span class="break-any text-sm">{label}</span>
    </button>
{/snippet}

{#if fullCustom}
    <div
        class="fixed inset-0 z-50 h-dvh w-full overflow-y-auto"
        role="presentation"
        bind:this={scrollContainer}
        onclick={(event) => { if (event.target === event.currentTarget) close(); }}
    >
        <!-- svelte-ignore a11y_click_events_have_key_events -->
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <div
            class="chattext min-h-full w-full text-textcolor"
            bind:this={htmlContainer}
            onclick={onHTMLClick}
            oninput={onHTMLInput}
            onchange={onHTMLChange}
            onsubmit={(event) => event.preventDefault()}
        >
            {@html renderedHTML}
        </div>
        {#if !hasCustomCloseAction}
            <div class="fixed bottom-4 right-4 z-[60] flex items-center gap-2 rounded-lg border border-darkborderc bg-darkbg/90 p-2 shadow-xl">
                <Button styled="outlined" size="sm" onclick={skip}>{language.onboardingSkip}</Button>
                <Button size="sm" onclick={finish}>{language.onboardingDone}</Button>
                <button class="p-1 text-textcolor/60 hover:text-textcolor" onclick={close} aria-label={language.close}><XIcon size={16} /></button>
            </div>
        {/if}
    </div>
{:else}
    <div
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
        role="presentation"
        onclick={(event) => { if (event.target === event.currentTarget) close(); }}
    >
        <div class="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-lg bg-darkbg shadow-xl">
            <div class="flex shrink-0 items-center justify-between gap-2 border-b border-textcolor/10 px-5 py-3">
                <span class="flex min-w-0 items-center gap-2 truncate text-base font-semibold text-textcolor/90">
                    <CompassIcon size={18} class="shrink-0" />
                    <span class="truncate">{onboarding?.title || char?.name || language.onboarding}</span>
                    {#if preview}<span class="shrink-0 rounded bg-textcolor/10 px-2 py-0.5 text-xs text-textcolor/60">{language.preview}</span>{/if}
                </span>
                <button class="text-textcolor/50 hover:text-textcolor/90" onclick={close} aria-label={language.close}><XIcon size={18} /></button>
            </div>
            <div class="flex flex-1 flex-col gap-5 overflow-y-auto px-5 py-4 break-any" bind:this={scrollContainer}>
                {#if !onboarding}
                    <p class="text-sm text-textcolor/40">{language.noData}</p>
                {:else if onboarding.mode === "html"}
                    <!-- svelte-ignore a11y_click_events_have_key_events -->
                    <!-- svelte-ignore a11y_no_static_element_interactions -->
                    <div class="chattext prose max-w-full wrap-break-word text-textcolor" bind:this={htmlContainer} onclick={onHTMLClick} oninput={onHTMLInput} onchange={onHTMLChange} onsubmit={(event) => event.preventDefault()}>
                        {@html renderedHTML}
                    </div>
                {:else}
                    {#if onboarding.description}<p class="whitespace-pre-wrap text-sm text-textcolor/70">{onboarding.description}</p>{/if}
                    {#each questions as question (question.id)}
                        {@const invalid = showRequiredError && question.required && !isQuestionAnswered(question, answers)}
                        <section class="flex flex-col gap-2">
                            <div>
                                <h3 class="text-sm font-semibold text-textcolor/90">
                                    {question.title || question.varName}
                                    {#if question.required}<span class="text-draculared">*</span>{/if}
                                </h3>
                                {#if question.description}<p class="mt-0.5 whitespace-pre-wrap text-xs text-textcolor/50">{question.description}</p>{/if}
                            </div>
                            {#if question.type === "text"}
                                <TextInput size="sm" fullwidth placeholder={question.placeholder ?? ""} bind:value={answers[question.varName]} />
                            {:else}
                                <div class="flex flex-col gap-1.5" role={question.type === "single" ? "radiogroup" : "group"}>
                                    {#each question.options as option}
                                        {@const value = getOptionValue(option)}
                                        {#if question.type === "multiple"}
                                            {@render choice(parseMultipleValue(answers[question.varName]).includes(value), true, option.label || value, () => toggleMultiple(question, value))}
                                        {:else}
                                            {@render choice(answers[question.varName] === value, false, option.label || value, () => selectSingle(question, value))}
                                        {/if}
                                    {/each}
                                </div>
                            {/if}
                            {#if invalid}<span class="text-xs text-draculared">{language.onboardingRequiredMissing}</span>{/if}
                        </section>
                    {/each}
                {/if}
            </div>
            <div class="flex shrink-0 items-center justify-end gap-2 border-t border-textcolor/10 px-5 py-3">
                <Button styled="outlined" size="sm" onclick={skip}>{language.onboardingSkip}</Button>
                <Button size="sm" onclick={finish}>{language.onboardingDone}</Button>
            </div>
        </div>
    </div>
{/if}
