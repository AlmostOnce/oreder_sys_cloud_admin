import { describe, expect, it } from 'vitest'

import {
  buildSpecSaveRequest,
  createSpecGroupDraft,
  parseOptionPrice,
  toSpecDrafts,
} from '../spec-model.ts'
import type { ProductSpecificationGroup } from '../../../api/catalog.ts'

describe('菜品规格草稿模型', () => {
  it('草稿转换保留编号与必选标记且不修改原对象', () => {
    const source: ProductSpecificationGroup[] = [
      {
        groupId: 7,
        name: '口味',
        required: true,
        sortOrder: 10,
        options: [
          { optionId: 71, name: '清淡', additionalPrice: '0.00', sortOrder: 10 },
          { optionId: 72, name: '香辣', additionalPrice: 1.5, sortOrder: 20 },
        ],
      },
    ]
    const drafts = toSpecDrafts(source)
    expect(drafts).toEqual([
      {
        groupId: 7,
        name: '口味',
        required: true,
        options: [
          { optionId: 71, name: '清淡', priceText: '0.00' },
          { optionId: 72, name: '香辣', priceText: '1.5' },
        ],
      },
    ])
    drafts[0]!.name = '改过'
    expect(source[0]!.name).toBe('口味')
  })

  it('加价解析：空串当 0，拒绝负数/超两位小数/超大金额/非数字', () => {
    expect(parseOptionPrice('')).toBe(0)
    expect(parseOptionPrice('0.00')).toBe(0)
    expect(parseOptionPrice('1.5')).toBe(1.5)
    expect(parseOptionPrice('-1')).toBeNull()
    expect(parseOptionPrice('0.001')).toBeNull()
    expect(parseOptionPrice('100000000')).toBeNull()
    expect(parseOptionPrice('abc')).toBeNull()
  })

  it('组装请求体保留原编号并按顺序生成非负 sortOrder', () => {
    const drafts = toSpecDrafts([
      {
        groupId: 3,
        name: ' 口味 ',
        required: true,
        sortOrder: 99,
        options: [
          { optionId: 31, name: '清淡', additionalPrice: 0, sortOrder: 1 },
          { optionId: 32, name: '麻辣', additionalPrice: 0, sortOrder: 2 },
        ],
      },
    ])
    expect(buildSpecSaveRequest(drafts)).toEqual({
      groups: [
        {
          groupId: 3,
          name: '口味',
          required: true,
          sortOrder: 10,
          options: [
            { optionId: 31, name: '清淡', additionalPrice: 0, sortOrder: 10 },
            { optionId: 32, name: '麻辣', additionalPrice: 0, sortOrder: 20 },
          ],
        },
      ],
    })
  })

  it('空 groups 允许提交（对应清空全部规格）', () => {
    expect(buildSpecSaveRequest([])).toEqual({ groups: [] })
  })

  it('必选组缺少零加价选项时拒绝', () => {
    const draft = createSpecGroupDraft()
    draft.name = '份量'
    draft.required = true
    draft.options[0]!.name = '大份'
    draft.options[0]!.priceText = '2'
    expect(() => buildSpecSaveRequest([draft])).toThrow('零加价')
  })

  it('拒绝组名/选项名归一化重名、超组数与空选项组', () => {
    const g1 = createSpecGroupDraft()
    g1.name = '辣度'
    g1.options[0]!.name = '不辣'
    const g2 = createSpecGroupDraft()
    g2.name = ' 辣度 '
    g2.options[0]!.name = '特辣'
    expect(() => buildSpecSaveRequest([g1, g2])).toThrow('重名')

    g2.name = '甜度'
    g2.options[0]!.name = '无糖'
    g1.options.push({ optionId: null, name: '不辣', priceText: '0' })
    expect(() => buildSpecSaveRequest([g1])).toThrow('重名')

    const empty = createSpecGroupDraft()
    empty.name = '空组'
    empty.options = []
    expect(() => buildSpecSaveRequest([empty])).toThrow('1 至 20')

    const many = Array.from({ length: 11 }, (_, i) => {
      const g = createSpecGroupDraft()
      g.name = '组' + i
      g.options[0]!.name = '项' + i
      return g
    })
    expect(() => buildSpecSaveRequest(many)).toThrow('最多 10')
  })
})
