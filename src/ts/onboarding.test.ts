import { describe, expect, test } from 'vitest'
import {
    isQuestionAnswered,
    normalizeOnboarding,
    parseMultipleValue,
    stringifyMultipleValue,
    toggleMultipleValue,
} from './onboarding'
import type { OnboardingQuestion } from './storage/database.svelte'

describe('normalizeOnboarding', () => {
    test('returns undefined when a card has no onboarding', () => {
        expect(normalizeOnboarding(undefined)).toBeUndefined()
        expect(normalizeOnboarding('form')).toBeUndefined()
    })

    test('keeps a well-formed onboarding as is', () => {
        const onboarding = {
            enabled: true,
            mode: 'form',
            title: 'Start',
            description: 'Pick one',
            html: '<button>Choose</button>',
            floatingButton: true,
            floatingButtonHTML: '<span>Open</span>',
            fullCustomHTML: true,
            questions: [{
                id: 'q1',
                title: 'Class',
                description: '',
                type: 'multiple',
                varName: 'class',
                required: true,
                placeholder: '',
                options: [{ label: 'Hunter', value: 'hunter' }],
            }],
        }
        expect(normalizeOnboarding(onboarding)).toEqual(onboarding)
    })

    describe('onboarding answer helpers', () => {
        const question = (type: OnboardingQuestion['type']): OnboardingQuestion => ({
            id: 'q1',
            title: 'Question',
            type,
            varName: 'answer',
            required: true,
            options: [],
        })

        test('round-trips and toggles multiple-choice values', () => {
            expect(parseMultipleValue(stringifyMultipleValue(['a', 'b']))).toEqual(['a', 'b'])
            expect(toggleMultipleValue('["a"]', 'b')).toBe('["a","b"]')
            expect(toggleMultipleValue('["a","b"]', 'a')).toBe('["b"]')
            expect(parseMultipleValue('legacy')).toEqual(['legacy'])
        })

        test('checks required text and multiple-choice answers', () => {
            expect(isQuestionAnswered(question('text'), { answer: '  ' })).toBe(false)
            expect(isQuestionAnswered(question('multiple'), { answer: '[]' })).toBe(false)
            expect(isQuestionAnswered(question('multiple'), { answer: '["mage"]' })).toBe(true)
        })
    })

    test('coerces malformed fields instead of dropping the onboarding', () => {
        const normalized = normalizeOnboarding({
            enabled: 'yes',
            mode: 'popup',
            title: 3,
            questions: [null, { type: 'slider', options: [null, { label: 'A' }] }],
        })
        expect(normalized).toMatchObject({
            enabled: false,
            mode: 'form',
            title: '',
            floatingButton: false,
        })
        expect(normalized!.questions).toHaveLength(1)
        expect(normalized!.questions[0]).toMatchObject({
            type: 'single',
            varName: '',
            required: false,
            options: [{ label: 'A', value: '' }],
        })
        expect(normalized!.questions[0].id).not.toBe('')
    })
})
