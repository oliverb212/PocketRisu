<script lang="ts">
    import { EyeIcon, PlusIcon, TrashIcon, XIcon } from "@lucide/svelte";
    import { language } from "src/lang";
    import { DBState, selectedCharID } from "src/ts/stores.svelte";
    import type { character } from "src/ts/storage/database.svelte";
    import { createOnboarding, createOnboardingQuestion } from "src/ts/onboarding";
    import CheckInput from "../UI/GUI/CheckInput.svelte";
    import TextInput from "../UI/GUI/TextInput.svelte";
    import TextAreaInput from "../UI/GUI/TextAreaInput.svelte";
    import SelectInput from "../UI/GUI/SelectInput.svelte";
    import OptionInput from "../UI/GUI/OptionInput.svelte";
    import SegmentedControl from "../UI/GUI/SegmentedControl.svelte";
    import Button from "../UI/GUI/Button.svelte";
    import OnboardingModal from "../Others/OnboardingModal.svelte";

    const char = $derived(DBState.db.characters[$selectedCharID] as character);
    let showPreview = $state(false);
    const modeOptions = [
        { value: "form", label: language.onboardingModeForm },
        { value: "html", label: language.onboardingModeHTML },
    ];

    function ensureOnboarding(enabled: boolean) {
        if (enabled && !char.onboarding) char.onboarding = createOnboarding();
        else if (char.onboarding) char.onboarding.enabled = enabled;
    }
</script>

<section class="mt-4 flex flex-col gap-2">
    <CheckInput
        check={!!char.onboarding?.enabled}
        name={language.onboardingEnable}
        onChange={ensureOnboarding}
    />
</section>

{#if char.onboarding?.enabled}
    <div class="mt-2 flex flex-col gap-2 rounded-md border border-darkborderc p-3">
        <div class="flex flex-wrap items-center gap-2">
            <SegmentedControl bind:value={char.onboarding.mode} options={modeOptions} size="sm" />
            <div class="flex-1"></div>
            <Button size="sm" styled="outlined" onclick={() => { showPreview = true }}>
                <span class="flex items-center gap-1.5"><EyeIcon size={14} />{language.preview}</span>
            </Button>
        </div>

        <CheckInput bind:check={char.onboarding.floatingButton} name={language.onboardingFloatingButton} margin={false} />
        {#if char.onboarding.floatingButton}
            <span class="text-sm text-textcolor2">{language.onboardingFloatingButtonHTML}</span>
            <TextAreaInput highlight margin="none" autocomplete="off" bind:value={char.onboarding.floatingButtonHTML} />
        {/if}

        <span class="text-sm text-textcolor2">{language.onboardingTitle}</span>
        <TextInput size="sm" fullwidth bind:value={char.onboarding.title} placeholder={char.name} />

        {#if char.onboarding.mode === "html"}
            <CheckInput bind:check={char.onboarding.fullCustomHTML} name={language.onboardingFullCustomHTML} margin={false} />
            <span class="text-sm text-textcolor2">{language.onboardingHTMLHelp}</span>
            <TextAreaInput highlight margin="none" autocomplete="off" bind:value={char.onboarding.html} />
        {:else}
            <span class="text-sm text-textcolor2">{language.onboardingDescription}</span>
            <TextAreaInput margin="none" autocomplete="off" bind:value={char.onboarding.description} />
            {#each char.onboarding.questions as question, i (question.id)}
                <div class="mt-2 flex flex-col gap-2 rounded-md border border-darkborderc bg-darkbg p-3">
                    <div class="flex items-center gap-2">
                        <span class="text-xs font-medium text-textcolor2">{language.onboardingQuestion} {i + 1}</span>
                        <div class="flex-1"></div>
                        <button class="text-textcolor2 hover:text-draculared" aria-label={language.remove} onclick={() => char.onboarding!.questions.splice(i, 1)}>
                            <TrashIcon size={16} />
                        </button>
                    </div>
                    <TextInput size="sm" fullwidth bind:value={question.title} placeholder={language.onboardingQuestion} />
                    <TextInput size="sm" fullwidth bind:value={question.description} placeholder={language.description} />
                    <div class="flex flex-wrap gap-2">
                        <div class="flex min-w-32 flex-1 flex-col gap-1">
                            <span class="text-xs text-textcolor2">{language.onboardingVarName}</span>
                            <TextInput size="sm" fullwidth bind:value={question.varName} placeholder="varname" />
                        </div>
                        <div class="flex min-w-32 flex-1 flex-col gap-1">
                            <span class="text-xs text-textcolor2">{language.type}</span>
                            <SelectInput size="sm" bind:value={question.type}>
                                <OptionInput value="single">{language.onboardingTypeSingle}</OptionInput>
                                <OptionInput value="multiple">{language.onboardingTypeMultiple}</OptionInput>
                                <OptionInput value="text">{language.onboardingTypeText}</OptionInput>
                            </SelectInput>
                        </div>
                    </div>
                    {#if !question.varName}
                        <span class="text-xs text-draculared">{language.onboardingVarNameMissing}</span>
                    {/if}
                    {#if question.type === "text"}
                        <TextInput size="sm" fullwidth bind:value={question.placeholder} placeholder={language.onboardingPlaceholder} />
                    {:else}
                        {#each question.options as option, j}
                            <div class="flex items-center gap-2">
                                <TextInput size="sm" className="min-w-0 flex-1" bind:value={option.label} placeholder={language.onboardingOptionLabel} />
                                <TextInput size="sm" className="min-w-0 flex-1" bind:value={option.value} placeholder={language.onboardingOptionValue} />
                                <button class="shrink-0 text-textcolor2 hover:text-draculared" aria-label={language.remove} onclick={() => question.options.splice(j, 1)}>
                                    <XIcon size={16} />
                                </button>
                            </div>
                        {/each}
                        <button class="self-start flex items-center gap-1 text-sm text-textcolor2 hover:text-primary" onclick={() => question.options.push({ label: "", value: "" })}>
                            <PlusIcon size={14} />{language.onboardingAddOption}
                        </button>
                    {/if}
                    <CheckInput bind:check={question.required} name={language.onboardingRequired} margin={false} />
                </div>
            {/each}
            <button class="mt-2 flex w-full items-center justify-center gap-1 rounded-md border border-dashed border-darkborderc py-2 text-sm text-textcolor2 hover:text-primary" onclick={() => char.onboarding!.questions.push(createOnboardingQuestion())}>
                <PlusIcon size={16} />{language.onboardingAddQuestion}
            </button>
        {/if}
    </div>
{/if}

{#if showPreview}
    <OnboardingModal preview onclose={() => { showPreview = false }} />
{/if}
