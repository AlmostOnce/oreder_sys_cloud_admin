import type { ProductSpecificationGroup, ProductSpecificationsSaveRequest } from '../../api/catalog.ts'

/**
 * 规格弹窗纯逻辑模型：草稿结构、受控口味词表提示与服务端规则对齐校验。
 *
 * 把校验与请求体组装抽成纯函数，便于单测覆盖后端 validate() 的关键规则，
 * 同时避免在 1400 多行的 WindowCatalogView.vue 内堆叠难以维护的字符串拼接校验。
 */

/** 受控口味词表版本，与后端 TasteTagVocabulary.VERSION 对齐；仅用于界面提示定位。 */
export const TASTE_VOCAB_VERSION = 'taste-vocab-v1'

/** 一行受控词表提示：组名匹配规则 + 词表内可识别的常用选项名。 */
export interface TasteVocabHintRow {
  label: string
  rule: string
  options: string
}

/**
 * 与 product-api TasteTagVocabulary 完全一致的组名规则与选项别名清单。
 * 词表变更并递增 VERSION 时需同步更新本常量；此处只作录入参考，不参与服务端校验。
 */
export const TASTE_VOCAB_HINT_ROWS: readonly TasteVocabHintRow[] = [
  {
    label: '辣度',
    rule: '组名含「辣」',
    options: '不辣、免辣、微辣、少辣、小辣、中辣、正常辣、特辣、重辣、爆辣',
  },
  {
    label: '糖度',
    rule: '组名含「糖」或「甜」',
    options: '无糖、不加糖、少糖、微糖、半糖、正常糖、标准糖、全糖',
  },
  {
    label: '温度',
    rule: '组名含「温」或「冰」',
    options: '热、温、常温、去冰、少冰、正常冰、多冰',
  },
  {
    label: '风味',
    rule: '组名精确为：口味、风味、酱料、酱汁、蘸料、口味选择',
    options: '原味、清淡、香辣、酸辣、麻辣、蒜香、葱香、酱香、咖喱、孜然、黑椒、椒盐、五香、烧烤、番茄、酸甜、芝士、咸蛋黄',
  },
]

/** 规格选项草稿：加价用字符串承接输入，避免输入小数点时 v-model.number 自动转数字造成光标跳动。 */
export interface SpecOptionDraft {
  optionId: number | null
  name: string
  priceText: string
}

/** 规格组草稿：组内 options 顺序即保存后的展示顺序（保存时换算为非负递增 sortOrder）。 */
export interface SpecGroupDraft {
  groupId: number | null
  name: string
  required: boolean
  options: SpecOptionDraft[]
}

/** 由服务端启用规格视图生成可编辑草稿；复制数组避免直接改接口返回对象。 */
export function toSpecDrafts(list: readonly ProductSpecificationGroup[]): SpecGroupDraft[] {
  return list.map((group) => ({
    groupId: group.groupId,
    name: group.name,
    required: Boolean(group.required),
    options: (group.options ?? []).map((option) => ({
      optionId: option.optionId,
      name: option.name,
      priceText: String(option.additionalPrice ?? 0),
    })),
  }))
}

/** 新建一个空规格组草稿（默认含一个零加价选项，降低保存时校验失败概率）。 */
export function createSpecGroupDraft(): SpecGroupDraft {
  return { groupId: null, name: '', required: false, options: [createSpecOptionDraft()] }
}

/** 新建一个零加价选项草稿。 */
export function createSpecOptionDraft(): SpecOptionDraft {
  return { optionId: null, name: '', priceText: '0' }
}

/**
 * 解析加价输入：空串按 0 处理（规格选项常无需加价），非空须为非负、最多两位小数的数字，
 * 且不超过 DECIMAL(10,2) 业务上限 99999999.99。
 */
export function parseOptionPrice(text: string): number | null {
  const trimmed = text.trim()
  if (trimmed === '') return 0
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null
  const value = Number(trimmed)
  if (!Number.isFinite(value) || value > 99999999.99) return null
  return value
}

/**
 * 校验草稿并组装 PUT /specifications 的整份替换请求体。
 *
 * 规则与 product-service ProductSpecificationServiceImpl.validate() 一一对应：
 * - 最多 10 组；组名非空且 ≤50 字、去空白转小写后同菜品唯一；组编号不重复；
 * - 每组 1–20 个选项；选项名非空且 ≤50 字、同组归一化唯一；选项编号不重复；
 * - 加价 ≥0、最多两位小数、≤99999999.99；sortOrder 非负（由数组顺序生成 10,20,...）；
 * - 必选组（required=true）至少包含一个零加价选项（否则学生无法在不额外付费情况下完成必选选择）。
 *
 * @throws Error 校验失败时抛出可直接展示给用户的中文错误信息
 */
export function buildSpecSaveRequest(drafts: readonly SpecGroupDraft[]): ProductSpecificationsSaveRequest {
  if (drafts.length > 10) {
    throw new Error('规格组最多 10 组。')
  }
  const groupKeys = new Set<string>()
  const groupIds = new Set<number>()
  const groups: ProductSpecificationsSaveRequest['groups'] = []

  for (let gi = 0; gi < drafts.length; gi++) {
    const draft = drafts[gi]!
    const name = draft.name.trim()
    if (!name || name.length > 50) {
      throw new Error(`第 ${gi + 1} 组的名称不能为空且不超过 50 字。`)
    }
    const groupKey = name.toLowerCase()
    if (groupKeys.has(groupKey)) {
      throw new Error(`规格组「${name}」重名。`)
    }
    groupKeys.add(groupKey)

    if (draft.groupId != null) {
      if (groupIds.has(draft.groupId)) {
        throw new Error(`规格组「${name}」编号重复。`)
      }
      groupIds.add(draft.groupId)
    }

    if (draft.options.length < 1 || draft.options.length > 20) {
      throw new Error(`规格组「${name}」需包含 1 至 20 个选项。`)
    }

    const optionKeys = new Set<string>()
    const optionIds = new Set<number>()
    let hasZeroPrice = false
    const options: ProductSpecificationsSaveRequest['groups'][number]['options'] = []

    for (let oi = 0; oi < draft.options.length; oi++) {
      const option = draft.options[oi]!
      const optionName = option.name.trim()
      if (!optionName || optionName.length > 50) {
        throw new Error(`「${name}」第 ${oi + 1} 个选项名称不能为空且不超过 50 字。`)
      }
      const optionKey = optionName.toLowerCase()
      if (optionKeys.has(optionKey)) {
        throw new Error(`「${name}」内选项「${optionName}」重名。`)
      }
      optionKeys.add(optionKey)

      const price = parseOptionPrice(option.priceText)
      if (price == null) {
        throw new Error(`「${name}」选项「${optionName}」的加价须为不小于 0 且最多两位小数的金额。`)
      }
      if (price === 0) hasZeroPrice = true

      if (option.optionId != null) {
        if (optionIds.has(option.optionId)) {
          throw new Error(`选项「${optionName}」编号重复。`)
        }
        optionIds.add(option.optionId)
      }

      options.push({
        optionId: option.optionId,
        name: optionName,
        additionalPrice: price,
        sortOrder: (oi + 1) * 10,
      })
    }

    if (draft.required && !hasZeroPrice) {
      throw new Error(`必选组「${name}」至少需要一个零加价选项。`)
    }

    groups.push({
      groupId: draft.groupId,
      name,
      required: Boolean(draft.required),
      sortOrder: (gi + 1) * 10,
      options,
    })
  }

  return { groups }
}
