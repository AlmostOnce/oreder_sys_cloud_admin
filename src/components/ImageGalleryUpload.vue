<template>
  <div class="ops-gallery">
    <div class="ops-gallery__head">
      <span class="ops-field__label" :id="id + '-label'">{{ label }}</span>
      <span class="ops-gallery__counter">{{ items.length }} / {{ max }}</span>
    </div>

    <ul class="ops-gallery__grid" :aria-labelledby="id + '-label'">
      <li v-for="(item, index) in items" :key="item.id" class="ops-gallery__item">
        <div class="ops-gallery__frame">
          <img :src="item.url" :alt="`第 ${index + 1} 张档口图片`" />
          <span v-if="index === 0" class="ops-gallery__badge">封面</span>
          <span v-else-if="!item.fileKey" class="ops-gallery__badge ops-gallery__badge--draft"
            >待上传</span
          >
        </div>
        <div class="ops-gallery__actions">
          <button
            v-if="index > 0"
            type="button"
            class="ops-gallery__action"
            :disabled="disabled"
            @click="moveToFront(index)"
          >
            设为封面
          </button>
          <button
            type="button"
            class="ops-gallery__action ops-gallery__action--danger"
            :disabled="disabled"
            @click="remove(index)"
          >
            移出
          </button>
        </div>
      </li>
      <li v-if="items.length === 0" class="ops-gallery__empty">
        还没有档口图片，学生端会显示默认样式。
      </li>
    </ul>

    <div class="ops-gallery__controls">
      <label
        class="ops-file-picker"
        :class="{ 'is-disabled': disabled || items.length >= max }"
        :for="id"
      >
        <span>{{ items.length >= max ? `已达 ${max} 张上限` : '添加图片' }}</span>
        <input
          :id="id"
          class="ops-file-picker__input"
          type="file"
          multiple
          accept=".jpg,.jpeg,.png,.gif,.webp,image/jpeg,image/png,image/gif,image/webp"
          :disabled="disabled || items.length >= max"
          :aria-labelledby="id + '-label'"
          @change="chooseFiles"
        />
      </label>
      <span class="ops-gallery__hint">
        按顺序展示，第一张为封面；JPG / PNG / GIF / WebP，单张最大 5 MB。
      </span>
    </div>

    <span v-if="validationMessage" class="ops-field__error" role="alert">
      {{ validationMessage }}
    </span>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'

/**
 * 图库草稿条目。
 *
 * `fileKey` 与 `file` 互斥：来自服务端的条目只有键与地址，新选文件只有 File 与本地预览地址。
 * 保存时由父组件先把 `file` 逐个上传换成键，再按数组顺序整体提交。
 */
export interface GalleryDraftItem {
  /** 本地唯一标识，仅用于列表渲染与定位，不提交给服务端。 */
  id: string
  /** 服务端文件键；新选文件尚未上传时为 null。 */
  fileKey: string | null
  /** 展示地址：已有图片用服务端地址，新选文件用本地 object URL。 */
  url: string
  /** 待上传文件；已有图片为 null。 */
  file: File | null
}

/**
 * 多图选择组件：维护「已有图片 + 待上传文件」的有序草稿列表。
 *
 * 职责：只负责选文件、排序、移除与前端预校验，不发起任何请求；
 * 上传与绑定由父组件编排，这样超时、部分失败与孤儿文件清理仍集中在页面一处。
 * 边界：
 * - 顺序即展示顺序，第一张是封面，最多 `max` 张（与后端 WindowImagesRequest 的 5 张一致）；
 * - 本地预览用 object URL，移除条目或组件卸载时必须释放；
 * - 服务端地址原样透传，不在这里拼网关前缀。
 */
const props = withDefaults(
  defineProps<{
    id: string
    label: string
    modelValue?: GalleryDraftItem[]
    max?: number
    disabled?: boolean
  }>(),
  {
    modelValue: () => [],
    max: 5,
    disabled: false,
  },
)

const emit = defineEmits<{
  'update:modelValue': [items: GalleryDraftItem[]]
}>()

/** 前端预校验失败时的中文提示；为空表示当前操作合法。 */
const validationMessage = ref('')
/** 由本组件创建、尚未释放的 object URL，用于移除与卸载时统一回收。 */
const objectUrls = new Set<string>()
/** 条目自增序号，保证同一个文件重复选择时 key 仍唯一。 */
let itemSequence = 0

/** 当前草稿列表；父组件是唯一数据源，这里只读。 */
const items = computed(() => props.modelValue)

/**
 * 父组件整体替换列表时（切换档口、保存后重载）回收不再被引用的本地预览地址。
 *
 * 不依赖子组件卸载：档口切换时组件实例会复用，仅换 props，旧 URL 不会被自动回收。
 */
watch(
  () => props.modelValue,
  (next) => {
    const alive = new Set(next.map((item) => item.url))
    for (const url of objectUrls) {
      if (alive.has(url)) continue
      URL.revokeObjectURL(url)
      objectUrls.delete(url)
    }
  },
  { deep: true },
)

/** 读取多选文件：逐个预校验，合法的转成草稿条目追加到末尾。 */
function chooseFiles(event: Event): void {
  const input = event.target as HTMLInputElement
  const chosen = Array.from(input.files ?? [])
  // 浏览器对同一路径的文件不会再次触发 change，读取后立即清空原生输入值。
  input.value = ''
  validationMessage.value = ''
  if (chosen.length === 0) return

  const allowedTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp']
  const accepted: GalleryDraftItem[] = []
  let rejected = ''
  for (const file of chosen) {
    if (props.modelValue.length + accepted.length >= props.max) {
      rejected = `最多 ${props.max} 张，多出的文件未加入。`
      break
    }
    if (!allowedTypes.includes(file.type.toLocaleLowerCase())) {
      rejected = `${file.name} 不是 JPG、PNG、GIF 或 WebP 图片，已跳过。`
      continue
    }
    if (file.size > 5 * 1024 * 1024) {
      rejected = `${file.name} 超过 5 MB，已跳过。`
      continue
    }
    const url = URL.createObjectURL(file)
    objectUrls.add(url)
    itemSequence += 1
    accepted.push({ id: `draft-${itemSequence}`, fileKey: null, url, file })
  }

  if (rejected) validationMessage.value = rejected
  if (accepted.length > 0) emit('update:modelValue', [...props.modelValue, ...accepted])
}

/** 移出指定位置；本地预览地址随条目一起释放。 */
function remove(index: number): void {
  if (props.disabled) return
  const target = props.modelValue[index]
  if (!target) return
  if (objectUrls.has(target.url)) {
    URL.revokeObjectURL(target.url)
    objectUrls.delete(target.url)
  }
  validationMessage.value = ''
  emit(
    'update:modelValue',
    props.modelValue.filter((_, position) => position !== index),
  )
}

/** 把指定图片移到首位，即设为封面；其余顺序不变。 */
function moveToFront(index: number): void {
  if (props.disabled || index <= 0) return
  const next = [...props.modelValue]
  const [target] = next.splice(index, 1)
  if (!target) return
  next.unshift(target)
  emit('update:modelValue', next)
}

/** 组件卸载时释放全部本地预览地址。 */
onBeforeUnmount(() => {
  for (const url of objectUrls) URL.revokeObjectURL(url)
  objectUrls.clear()
})
</script>

<style scoped>
/*
 * 图库编辑器私有样式。
 *
 * 只新增「缩略图网格 + 封面角标 + 条目内小动作」这一层；文件选择按钮复用公共
 * .ops-file-picker，颜色、圆角、阴影、时长一律引用 --ops-* 令牌。
 */
.ops-gallery {
  display: grid;
  gap: 10px;
}

/* 标题与张数计数同一基线：计数靠右，便于一眼看出还剩几个位置。 */
.ops-gallery__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}

.ops-gallery__counter {
  color: var(--ops-muted);
  font-family: var(--font-mono);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}

/*
 * 五列自适应网格：单张最小 104px，容器变窄时自动减列，
 * 不用媒体查询硬编码断点，卡片宽度始终一致。
 */
.ops-gallery__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(104px, 1fr));
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.ops-gallery__item {
  display: grid;
  gap: 6px;
  min-width: 0;
}

/* 缩略图框：固定 4:3，圆角与菜品缩略图同档，边框把浅色图片从玻璃底上拎出来。 */
.ops-gallery__frame {
  position: relative;
  overflow: hidden;
  aspect-ratio: 4 / 3;
  border: 1px solid var(--ops-border);
  border-radius: var(--ops-radius-control);
  background: var(--ops-surface-sunken);
}

.ops-gallery__frame img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

/*
 * 角标压在左上角：封面用蜂蜜金软底（可操作/重点），待上传用中性灰，
 * 两者都不使用成功色——图片状态不是业务完成态。
 */
.ops-gallery__badge {
  position: absolute;
  top: 6px;
  left: 6px;
  padding: 1px 6px;
  border-radius: var(--ops-radius-pill);
  color: var(--ops-honey-strong);
  background: var(--ops-surface);
  box-shadow: inset 0 0 0 1px var(--ops-honey-line);
  font-size: 10px;
  font-weight: 500;
}

.ops-gallery__badge--draft {
  color: var(--ops-ink-secondary);
  box-shadow: inset 0 0 0 1px var(--ops-border);
}

/* 条目动作：两个纯文字按钮并排，尺寸够点但视觉权重低于主按钮。 */
.ops-gallery__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.ops-gallery__action {
  padding: 0;
  border: 0;
  color: var(--ops-primary);
  background: transparent;
  font-size: 11px;
  line-height: 1.6;
  cursor: pointer;
}

.ops-gallery__action--danger {
  color: var(--ops-danger);
}

.ops-gallery__action:disabled {
  color: var(--ops-muted);
  cursor: not-allowed;
}

.ops-gallery__action:focus-visible {
  border-radius: 4px;
  outline: 2px solid var(--ops-primary);
  outline-offset: 2px;
}

/* 空态占满整行：图库为空时不留五个空格子，避免读成「图片加载失败」。 */
.ops-gallery__empty {
  grid-column: 1 / -1;
  padding: 18px 14px;
  border: 1px dashed var(--ops-border);
  border-radius: var(--ops-radius-control);
  color: var(--ops-muted);
  background: var(--ops-glass);
  font-size: 12px;
  text-align: center;
}

.ops-gallery__controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
}

.ops-gallery__hint {
  color: var(--ops-muted);
  font-size: 11px;
  line-height: 1.6;
}
</style>
