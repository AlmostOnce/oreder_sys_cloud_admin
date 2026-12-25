<template>
  <main class="ops-page" aria-labelledby="page-title">
    <nav class="ops-breadcrumb" aria-label="面包屑导航">
      <RouterLink :to="{ name: 'windows' }">档口管理</RouterLink>
      <span aria-hidden="true">/</span>
      <span>{{ windowInfo?.windowName || '菜单管理' }}</span>
    </nav>

    <section class="ops-page-heading ops-catalog-heading">
      <div>
        <h1 id="page-title">{{ windowInfo?.windowName || '菜单管理' }}</h1>
      </div>
      <BaseButton variant="neutral" @click="$router.push({ name: 'windows' })">返回档口</BaseButton>
    </section>

    <p v-if="!canWriteCatalog" class="ops-inline-note" role="status">
      餐厅经理对菜单只读，可查看菜品并对违规菜品紧急下架；新建、改价、改分类与更换菜品图请联系档口负责人。档口图片仍可自行维护。
    </p>

    <TableState
      v-if="loading || loadError"
      :loading="loading"
      :error="loadError"
      :empty="false"
      @retry="loadRecords"
    />

    <template v-else-if="windowInfo">
      <!--
        概览卡：四张玻璃卡复用公共 .ops-stat-grid / .ops-stat-card。
        数值取自本页已加载的分类与菜品数组（两个接口都返回全量、无分页），不发额外请求；
        放在内容分支内，加载失败时整页只留状态区，不会出现「0 个菜品」的错误读数。
      -->
      <section class="ops-stat-grid catalog-stats" aria-label="菜单概览">
        <article
          v-for="(card, index) in statCards"
          :key="card.label"
          class="ops-stat-card ops-panel--rise"
          :style="{ '--i': index }"
        >
          <div class="ops-stat-card__head">
            <span class="ops-stat-card__label">{{ card.label }}</span>
            <span class="ops-stat-card__icon" aria-hidden="true">
              <svg viewBox="0 0 20 20">
                <path v-for="path in card.icon" :key="path" :d="path" />
              </svg>
            </span>
          </div>
          <strong class="ops-stat-card__value">{{ card.value }}</strong>
        </article>
      </section>

      <section
        class="ops-panel ops-panel--rise ops-image-panel"
        style="--i: 4"
        aria-labelledby="window-image-title"
      >
        <div class="ops-subsection-heading">
          <div class="ops-subsection-heading__copy">
            <span class="ops-subsection-heading__mark" aria-hidden="true">
              <svg viewBox="0 0 20 20">
                <path d="M3.5 5.5h13v9h-13Z" />
                <path d="M3.5 11.5l3.6-3 3 2.6 2.2-1.8 4.2 3.4" />
                <path d="M12.8 8.2h.01" />
              </svg>
            </span>
            <h2 id="window-image-title">档口图片</h2>
          </div>
          <BaseButton
            v-if="galleryDirty"
            :loading="galleryBusy"
            :disabled="galleryBusy"
            @click="saveGallery"
          >
            保存图库
          </BaseButton>
        </div>
        <!--
          图库是「完整替换」语义：页面维护一份有序草稿（已有图片 + 待上传文件），
          保存时先逐个上传新文件换成文件键，再按顺序整体提交，
          这样中途放弃不会把半成品写进档口资料。
        -->
        <ImageGalleryUpload
          id="window-image-files"
          v-model="galleryItems"
          label="档口图片（按顺序展示）"
          :max="MAX_WINDOW_IMAGES"
          :disabled="galleryBusy"
        />
        <p v-if="galleryError" class="ops-alert ops-alert--error" role="alert">
          {{ galleryError }}
        </p>
      </section>

      <section
        class="ops-panel ops-list-panel ops-panel--rise ops-menu-section"
        style="--i: 5"
        aria-labelledby="categories-title"
      >
        <div class="ops-subsection-heading ops-subsection-heading--panel">
          <div class="ops-subsection-heading__copy">
            <span class="ops-subsection-heading__mark" aria-hidden="true">
              <svg viewBox="0 0 20 20">
                <path d="M3 6h5l1.6 2H17v7H3Z" />
              </svg>
            </span>
            <h2 id="categories-title">
              菜品分类 <span class="ops-count-mark">{{ categories.length }}</span>
            </h2>
          </div>
          <BaseButton v-if="canWriteCatalog" @click="openCategoryForm()">新建分类</BaseButton>
        </div>
        <TableState
          :loading="false"
          error=""
          :empty="categories.length === 0"
          empty-title="还没有菜品分类"
          :empty-description="
            canWriteCatalog ? '创建分类后，可以在菜品表单中选择归属分类。' : '这个档口还没有菜品分类。'
          "
        >
          <div class="ops-table-scroll" tabindex="0" aria-label="分类列表，可横向滚动">
            <table class="ops-table">
              <thead>
                <tr>
                  <th scope="col">分类</th>
                  <th scope="col">排序</th>
                  <th scope="col">状态</th>
                  <th scope="col" class="ops-table__actions-heading">操作</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="category in categories" :key="category.categoryId">
                  <th scope="row">
                    <span class="ops-table__primary">{{ category.categoryName }}</span>
                  </th>
                  <td>{{ category.sortOrder }}</td>
                  <td>
                    <span
                      class="ops-status"
                      :class="category.status === 1 ? 'ops-status--active' : 'ops-status--inactive'"
                    >
                      <i aria-hidden="true"></i>{{ category.status === 1 ? '启用' : '停用' }}
                    </span>
                  </td>
                  <td class="ops-table__actions">
                    <BaseButton
                      v-if="canWriteCatalog"
                      variant="quiet"
                      @click="openCategoryForm(category)"
                      >编辑</BaseButton
                    >
                    <BaseButton
                      v-if="canWriteCatalog && category.status === 1"
                      variant="danger"
                      @click="
                        askDeactivate({
                          kind: 'category',
                          id: category.categoryId,
                          name: category.categoryName,
                        })
                      "
                    >
                      停用
                    </BaseButton>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </TableState>
      </section>

      <section
        class="ops-panel ops-list-panel ops-panel--rise ops-menu-section"
        style="--i: 6"
        aria-labelledby="products-title"
      >
        <div class="ops-subsection-heading ops-subsection-heading--panel">
          <div class="ops-subsection-heading__copy">
            <span class="ops-subsection-heading__mark" aria-hidden="true">
              <svg viewBox="0 0 20 20">
                <path d="M3.5 10.5h13a6.5 6.5 0 0 1-13 0Z" />
                <path d="M6.5 7.5c0-1 .8-1.2.8-2M10 7.5c0-1 .8-1.2.8-2M13.5 7.5c0-1 .8-1.2.8-2" />
              </svg>
            </span>
            <h2 id="products-title">
              菜品 <span class="ops-count-mark">{{ products.length }}</span>
            </h2>
          </div>
          <BaseButton v-if="canWriteCatalog" @click="openProductForm()">新建菜品</BaseButton>
        </div>
        <TableState
          :loading="false"
          error=""
          :empty="products.length === 0"
          empty-title="这个档口还没有菜品"
          :empty-description="
            canWriteCatalog ? '创建菜品后，可继续设置价格、分类和售卖状态。' : '这个档口暂时没有菜品。'
          "
        >
          <div class="ops-table-scroll" tabindex="0" aria-label="菜品列表，可横向滚动">
            <table class="ops-table">
              <thead>
                <tr>
                  <th scope="col">菜品</th>
                  <th scope="col">分类</th>
                  <th scope="col">售价</th>
                  <th scope="col">售卖状态</th>
                  <th scope="col" class="ops-table__actions-heading">操作</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="product in products" :key="product.productId">
                  <th scope="row">
                    <span class="ops-product-cell">
                      <img
                        v-if="product.imageUrl"
                        :src="contentUrl(product.imageUrl)"
                        alt=""
                        loading="lazy"
                      />
                      <span v-else class="ops-product-cell__placeholder" aria-hidden="true"
                        >菜</span
                      >
                      <span>
                        <span class="ops-table__primary">{{ product.productName }}</span>
                        <span class="ops-table__secondary">{{ product.productCode }}</span>
                      </span>
                    </span>
                  </th>
                  <td>
                    {{
                      categories.find((item) => item.categoryId === product.categoryId)
                        ?.categoryName || '未分类'
                    }}
                  </td>
                  <td>¥ {{ Number(product.price).toFixed(2) }}</td>
                  <td>
                    <span
                      class="ops-status"
                      :class="
                        product.saleStatus === 1 ? 'ops-status--active' : 'ops-status--inactive'
                      "
                    >
                      <i aria-hidden="true"></i>{{ product.saleStatus === 1 ? '在售' : '已下架' }}
                    </span>
                  </td>
                  <td class="ops-table__actions">
                    <BaseButton
                      v-if="canWriteCatalog"
                      variant="quiet"
                      @click="openProductForm(product)"
                      >编辑</BaseButton
                    >
                    <BaseButton
                      v-if="canWriteCatalog"
                      variant="quiet"
                      @click="openSpecDialog(product)"
                      >规格</BaseButton
                    >
                    <BaseButton
                      v-if="product.saleStatus === 1"
                      variant="danger"
                      @click="
                        askDeactivate({
                          kind: 'product',
                          id: product.productId,
                          name: product.productName,
                        })
                      "
                    >
                      下架
                    </BaseButton>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </TableState>
      </section>
    </template>

    <dialog
      id="catalog-category-dialog"
      ref="categoryDialog"
      class="ops-dialog ops-dialog--float-host"
      @cancel="preventCloseWhileBusy($event, categoryBusy)"
    >
      <form v-if="dialogsReady" class="ops-dialog__form" novalidate @submit.prevent="saveCategory">
        <div class="ops-dialog__header">
          <h2>{{ editingCategory ? '编辑分类' : '新建分类' }}</h2>
        </div>
        <p v-if="categoryError" class="ops-alert ops-alert--error" role="alert">
          {{ categoryError }}
        </p>
        <FormField
          id="category-categoryName"
          label="分类名称"
          :error="categoryErrors.categoryName"
          required
        >
          <input
            id="category-categoryName"
            ref="categoryFirstField"
            v-model="categoryForm.categoryName"
            class="ops-input"
            maxlength="64"
            :aria-invalid="!!categoryErrors.categoryName"
            :aria-describedby="
              categoryErrors.categoryName ? 'category-categoryName-error' : undefined
            "
          />
        </FormField>
        <div class="ops-form-grid">
          <FormField id="category-sortOrder" label="展示排序" :error="categoryErrors.sortOrder">
            <input
              id="category-sortOrder"
              v-model.number="categoryForm.sortOrder"
              class="ops-input"
              type="number"
              min="0"
              step="1"
              :aria-invalid="!!categoryErrors.sortOrder"
              :aria-describedby="categoryErrors.sortOrder ? 'category-sortOrder-error' : undefined"
            />
          </FormField>
          <FormField id="category-status" label="分类状态">
            <el-select
              id="category-status"
              v-model="categoryForm.status"
              class="catalog-dialog-select"
              append-to="#catalog-category-dialog"
            >
              <el-option :value="1" label="启用" />
              <el-option :value="0" label="停用" />
            </el-select>
          </FormField>
        </div>
        <div class="ops-dialog__actions">
          <BaseButton variant="neutral" :disabled="categoryBusy" @click="categoryDialog?.close()"
            >取消</BaseButton
          >
          <BaseButton type="submit" :loading="categoryBusy">{{
            editingCategory ? '保存更改' : '创建分类'
          }}</BaseButton>
        </div>
      </form>
    </dialog>

    <dialog
      id="catalog-product-dialog"
      ref="productDialog"
      class="ops-dialog ops-dialog--float-host"
      @cancel="preventCloseWhileBusy($event, productBusy)"
    >
      <form v-if="dialogsReady" class="ops-dialog__form" novalidate @submit.prevent="saveProduct">
        <div class="ops-dialog__header">
          <h2>{{ editingProduct ? '编辑菜品' : '新建菜品' }}</h2>
        </div>
        <p v-if="productError" class="ops-alert ops-alert--error" role="alert">
          {{ productError }}
        </p>
        <div class="ops-form-grid">
          <FormField
            id="product-productCode"
            label="菜品编码"
            :error="productErrors.productCode"
            required
          >
            <input
              id="product-productCode"
              ref="productFirstField"
              v-model="productForm.productCode"
              class="ops-input"
              maxlength="64"
              :aria-invalid="!!productErrors.productCode"
              :aria-describedby="
                productErrors.productCode ? 'product-productCode-error' : undefined
              "
            />
          </FormField>
          <FormField
            id="product-productName"
            label="菜品名称"
            :error="productErrors.productName"
            required
          >
            <input
              id="product-productName"
              v-model="productForm.productName"
              class="ops-input"
              maxlength="128"
              :aria-invalid="!!productErrors.productName"
              :aria-describedby="
                productErrors.productName ? 'product-productName-error' : undefined
              "
            />
          </FormField>
          <FormField id="product-categoryId" label="所属分类">
            <!--
              「未分类」用 0 作为哨兵值：组件库把 null 视作空值，直接绑定 null 会
              退化成占位提示、选中后显示不出「未分类」；categoryIdModel 负责在
              0 与提交用的 null 之间转换。
              append-to 指回对话框：showModal 的原生 dialog 位于顶层，
              挂到 body 的浮层会被遮住。
            -->
            <el-select
              id="product-categoryId"
              v-model="categoryIdModel"
              class="catalog-dialog-select"
              append-to="#catalog-product-dialog"
            >
              <el-option :value="0" label="未分类" />
              <el-option
                v-for="category in categories"
                :key="category.categoryId"
                :value="category.categoryId"
                :label="`${category.categoryName}${category.status === 0 ? '（已停用）' : ''}`"
              />
            </el-select>
          </FormField>
          <FormField
            id="product-price"
            label="售价（人民币）"
            description="最多保留两位小数。"
            :error="productErrors.price"
            required
          >
            <input
              id="product-price"
              v-model.number="productForm.price"
              class="ops-input"
              type="number"
              min="0"
              max="99999999.99"
              step="0.01"
              :aria-invalid="!!productErrors.price"
              :aria-describedby="productErrors.price ? 'product-price-error' : 'product-price-hint'"
            />
          </FormField>
          <FormField id="product-saleStatus" label="售卖状态">
            <el-select
              id="product-saleStatus"
              v-model="productForm.saleStatus"
              class="catalog-dialog-select"
              append-to="#catalog-product-dialog"
            >
              <el-option :value="1" label="在售" />
              <el-option :value="0" label="下架" />
            </el-select>
          </FormField>
          <FormField id="product-sortOrder" label="展示排序" :error="productErrors.sortOrder">
            <input
              id="product-sortOrder"
              v-model.number="productForm.sortOrder"
              class="ops-input"
              type="number"
              min="0"
              step="1"
              :aria-invalid="!!productErrors.sortOrder"
              :aria-describedby="productErrors.sortOrder ? 'product-sortOrder-error' : undefined"
            />
          </FormField>
          <FormField id="product-description" label="菜品描述" :error="productErrors.description">
            <textarea
              id="product-description"
              v-model="productForm.description"
              class="ops-input ops-textarea resize-none"
              maxlength="500"
              rows="3"
              :aria-invalid="!!productErrors.description"
              :aria-describedby="
                productErrors.description ? 'product-description-error' : undefined
              "
            ></textarea>
          </FormField>
        </div>
        <div v-if="canWriteCatalog && editingProduct" class="ops-dialog-image">
          <ImageUpload
            id="product-image-file"
            v-model="productImageFile"
            label="更换菜品图片"
            :current-url="contentUrl(editingProduct.imageUrl)"
            :current-alt="editingProduct.productName + '当前图片'"
            :disabled="productBusy || imageBusy"
          />
          <p class="ops-form-note">
            图片将在菜品资料保存后上传并绑定。若图片绑定失败，资料更改仍会保留，但当前图片不变。
          </p>
        </div>
        <div class="ops-dialog__actions">
          <BaseButton variant="neutral" :disabled="productBusy" @click="productDialog?.close()"
            >取消</BaseButton
          >
          <BaseButton type="submit" :loading="productBusy">{{
            editingProduct ? '保存更改' : '创建菜品'
          }}</BaseButton>
        </div>
      </form>
    </dialog>

    <!--
      菜品规格整份编辑弹窗：后端接口早已存在，但前端此前未接入，店主无法在线配置口味规格。
      草稿本地编辑、点击「保存规格」才一次性 PUT 替换；切换档口会强制关闭并作废进行中的读取。
    -->
    <dialog
      id="catalog-spec-dialog"
      ref="specDialog"
      class="ops-dialog ops-dialog--float-host spec-dialog"
      @cancel="preventCloseWhileBusy($event, specBusy)"
    >
      <form v-if="dialogsReady" class="ops-dialog__form" novalidate @submit.prevent="saveSpecs">
        <div class="ops-dialog__header">
          <h2>菜品规格{{ specTargetProduct ? ' · ' + specTargetProduct.productName : '' }}</h2>
        </div>
        <p v-if="specError" class="ops-alert ops-alert--error" role="alert">
          {{ specError }}
        </p>
        <p v-if="specLoading" class="ops-form-note">正在加载规格…</p>

        <details class="spec-vocab" open>
          <summary>口味词表参考（{{ TASTE_VOCAB_VERSION }}）</summary>
          <ul class="spec-vocab__list">
            <li v-for="row in TASTE_VOCAB_HINT_ROWS" :key="row.label">
              <strong>{{ row.label }}</strong><span>{{ row.rule }}：{{ row.options }}</span>
            </li>
          </ul>
        </details>

        <div class="spec-group-list">
          <section v-for="(group, gi) in specDrafts" :key="gi" class="spec-group-card">
            <div class="spec-group-head">
              <input
                v-model="group.name"
                class="ops-input spec-group-name"
                maxlength="50"
                placeholder="规格组名，如：口味"
                :aria-label="'第 ' + (gi + 1) + ' 组名称'"
                :disabled="specBusy || specLoading"
              />
              <label class="spec-required-check">
                <input v-model="group.required" type="checkbox" :disabled="specBusy || specLoading" />
                必选
              </label>
              <BaseButton
                variant="quiet"
                :disabled="specBusy || specLoading"
                @click="removeSpecGroup(gi)"
                >移除组</BaseButton
              >
            </div>
            <div class="spec-option-list">
              <div v-for="(option, oi) in group.options" :key="oi" class="spec-option-row">
                <input
                  v-model="option.name"
                  class="ops-input spec-option-name"
                  maxlength="50"
                  placeholder="选项名"
                  :aria-label="group.name + ' 第 ' + (oi + 1) + ' 个选项名'"
                  :disabled="specBusy || specLoading"
                />
                <input
                  v-model="option.priceText"
                  class="ops-input spec-option-price"
                  inputmode="decimal"
                  placeholder="加价 0"
                  aria-label="选项加价（元）"
                  :disabled="specBusy || specLoading"
                />
                <BaseButton
                  variant="quiet"
                  :disabled="specBusy || specLoading"
                  @click="group.options.splice(oi, 1)"
                  >移除</BaseButton
                >
              </div>
            </div>
            <div class="spec-group-foot">
              <BaseButton
                variant="quiet"
                :disabled="specBusy || specLoading || group.options.length >= 20"
                @click="group.options.push(createSpecOptionDraft())"
                >添加选项</BaseButton
              >
            </div>
          </section>
        </div>

        <div class="spec-group-foot">
          <BaseButton
            variant="quiet"
            :disabled="specBusy || specLoading || specDrafts.length >= 10"
            @click="addSpecGroup"
            >添加规格组</BaseButton
          >
        </div>

        <div class="ops-dialog__actions">
          <BaseButton variant="neutral" :disabled="specBusy" @click="specDialog?.close()"
            >取消</BaseButton
          >
          <BaseButton type="submit" :loading="specBusy" :disabled="specLoading">保存规格</BaseButton>
        </div>
      </form>
    </dialog>

    <ConfirmDialog
      v-model:open="confirmOpen"
      :title="confirmTitle"
      :description="confirmDescription"
      :confirm-label="pendingAction?.kind === 'product' ? '确认下架' : '确认停用'"
      danger
      :loading="confirmBusy"
      :error="confirmError"
      @confirm="confirmDeactivate"
    />
  </main>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import BaseButton from '../../components/BaseButton.vue'
import ConfirmDialog from '../../components/ConfirmDialog.vue'
import FormField from '../../components/FormField.vue'
import ImageGalleryUpload, {
  type GalleryDraftItem,
} from '../../components/ImageGalleryUpload.vue'
import ImageUpload from '../../components/ImageUpload.vue'
import TableState from '../../components/TableState.vue'
import { notify } from '../../admin/feedback.ts'
import {
  CATALOG_WRITE_ALLOWED_ROLES,
  roleCanAccess,
} from '../../admin/permissions.ts'
import { useAuthStore } from '../../stores/auth.ts'
import {
  bindProductImage,
  bindWindowImages,
  createCategory,
  createProduct,
  disableCategory,
  listCategories,
  listProductSpecifications,
  listProducts,
  listWindows,
  replaceProductSpecifications,
  takeProductOffSale,
  updateCategory,
  updateProduct,
  type ProductAdmin,
  type ProductCategoryAdmin,
  type ProductSaveRequest,
  type CategorySaveRequest,
  type WindowAdmin,
} from '../../api/catalog.ts'
import {
  deleteManagedFile,
  imageContentUrl,
  imageUrlUsesFileKey,
  uploadManagedImage,
} from '../../api/files.ts'
import { describeApiError } from '../../api/http.ts'
import { ApiError } from '../../auth/errors.ts'
import {
  TASTE_VOCAB_HINT_ROWS,
  TASTE_VOCAB_VERSION,
  buildSpecSaveRequest,
  createSpecGroupDraft,
  createSpecOptionDraft,
  toSpecDrafts,
  type SpecGroupDraft,
} from './spec-model.ts'

/**
 * 档口菜单管理页：查看菜单；店主可维护分类、菜品与图片，餐厅经理只读并保留单品紧急下架。
 *
 * 职责：路由参数决定操作对象；页面负责展示、表单校验与上传流程编排，
 * 写权限由服务端的逐方法 @PreAuthorize 与数据范围双重校验。
 * 关键约束：
 * - 分类与菜品接口都返回数组，没有分页字段，因此本页不做分页；
 * - 图片替换是“先上传、再绑定”的两步写操作：绑定失败时必须区分“确定未绑定”和“结果未知”，
 *   结果未知时先重新读取确认，绝不删除可能已被引用的文件；
 * - 加载使用递增序号丢弃过期响应，避免切换档口后旧数据覆盖新档口内容。
 */
const route = useRoute()
const auth = useAuthStore()

/**
 * 菜单写权限。
 *
 * 餐厅经理对菜单只读，仅保留单品紧急下架；这里只控制入口呈现与表单守卫，
 * 真正的权限边界仍是服务端的逐方法 @PreAuthorize。
 */
const canWriteCatalog = computed(() =>
  roleCanAccess(auth.profile?.roleCode, CATALOG_WRITE_ALLOWED_ROLES),
)

/** 档口图库上限，与后端 WindowImagesRequest 的 @Size(max = 5) 保持一致。 */
const MAX_WINDOW_IMAGES = 5

/** 从路由解析档口 ID；非正整数视为无效地址，页面给出可恢复提示。 */
const routeWindowId = computed(() => {
  const value = Number(route.params.windowId)
  return Number.isSafeInteger(value) && value > 0 ? value : null
})

/** 当前档口资料；数据加载完成前为 null。 */
const windowInfo = ref<WindowAdmin | null>(null)
/** 当前档口下的分类列表。 */
const categories = ref<ProductCategoryAdmin[]>([])
/** 当前档口下的菜品列表。 */
const products = ref<ProductAdmin[]>([])
/** 首次及重试加载进行中，用于展示加载态。 */
const loading = ref(true)
/** 页面级错误文案；非空时展示重试入口。 */
const loadError = ref('')
const categoryDialog = ref<HTMLDialogElement | null>(null)
const productDialog = ref<HTMLDialogElement | null>(null)
const specDialog = ref<HTMLDialogElement | null>(null)
const categoryFirstField = ref<HTMLInputElement | null>(null)
const productFirstField = ref<HTMLInputElement | null>(null)
/** 分类表单提交中，用于禁用按钮并阻止关闭。 */
const categoryBusy = ref(false)
/** 菜品表单提交中，用于禁用按钮并阻止关闭。 */
const productBusy = ref(false)
/** 分类表单级错误。 */
const categoryError = ref('')
/** 菜品表单级错误。 */
const productError = ref('')
/** 分类字段级错误，键为字段名。 */
const categoryErrors = reactive<Record<string, string>>({})
/** 菜品字段级错误，键为字段名。 */
const productErrors = reactive<Record<string, string>>({})
/** 正在编辑的分类；null 表示新建。 */
const editingCategory = ref<ProductCategoryAdmin | null>(null)
/** 正在编辑的菜品；null 表示新建。 */
const editingProduct = ref<ProductAdmin | null>(null)
/** 菜品表单中待上传的新图片，只有编辑已有菜品时提交才会触发替换。 */
const productImageFile = ref<File | null>(null)
/** 档口图库的有序草稿：已有图片与待上传文件混排，保存时整体替换。 */
const galleryItems = ref<GalleryDraftItem[]>([])
/** 图库上传/绑定进行中。 */
const galleryBusy = ref(false)
/** 图库区错误文案。 */
const galleryError = ref('')
/** 菜品图片上传/绑定进行中。 */
const imageBusy = ref(false)
const confirmOpen = ref(false)
const confirmBusy = ref(false)
const confirmError = ref('')
/** 等待确认的停用/下架动作；用判别字段区分操作对象类型。 */
const pendingAction = ref<
  | { kind: 'category'; id: number; name: string }
  | { kind: 'product'; id: number; name: string }
  | null
>(null)
/** 每次加载自增的序号，用于丢弃过期响应。 */
let loadSequence = 0
/** 规格弹窗目标菜品；切换档口或关闭弹窗后重置，避免把 A 的规格写到 B。 */
const specTargetProduct = ref<ProductAdmin | null>(null)
/** 规格编辑草稿数组；保存时经 buildSpecSaveRequest 校验后一次性提交。 */
const specDrafts = ref<SpecGroupDraft[]>([])
const specLoading = ref(false)
const specBusy = ref(false)
const specError = ref('')
/** 规格读取自增序号：防止连续打开不同菜品规格时，慢响应覆盖当前弹窗内容。 */
let specLoadSequence = 0

const categoryForm = reactive({ categoryName: '', sortOrder: 0, status: 1 })
const productForm = reactive({
  categoryId: null as number | null,
  productCode: '',
  productName: '',
  description: '',
  price: 0,
  saleStatus: 1,
  sortOrder: 0,
})
/**
 * 分类下拉的代理值：0 表示「未分类」。
 * 组件库把 null 当空值处理，选中后不会显示选项文字，因此界面上用 0 承载
 * 「未分类」，写回表单时再还原成提交接口约定的 null。
 */
const categoryIdModel = computed<number>({
  get: () => productForm.categoryId ?? 0,
  set: (value) => {
    productForm.categoryId = value === 0 ? null : value
  },
})
const confirmTitle = computed(() =>
  pendingAction.value?.kind === 'product' ? '下架这道菜品？' : '停用这个分类？',
)
const confirmDescription = computed(() => {
  if (!pendingAction.value) return ''
  if (pendingAction.value.kind === 'product') {
    return '将下架“' + pendingAction.value.name + '”。记录不会被物理删除；之后仍可编辑并恢复在售。'
  }
  return (
    '将停用分类“' +
    pendingAction.value.name +
    '”。分类记录不会被物理删除，服务端会继续检查关联菜品约束。'
  )
})

/**
 * 概览卡数据。
 *
 * 统计对象是「当前路由档口」下的分类与菜品，全部取自本页已加载的两个数组；
 * 分类接口与菜品接口都返回全量数组，因此这里的合计与下面两张表的行数一致，不会出现
 * 「表里有 12 行、卡片写 10」这种自相矛盾。
 */
const statCards = computed(() => {
  const total = products.value.length
  const onSale = products.value.filter((product) => product.saleStatus === 1).length
  return [
    {
      label: '菜品分类',
      value: String(categories.value.length),
      icon: ['M3 6h5l1.6 2H17v7H3Z'],
    },
    {
      label: '菜品总数',
      value: String(total),
      icon: ['M3.5 10.5h13a6.5 6.5 0 0 1-13 0Z', 'M10 3.5v3'],
    },
    {
      label: '在售',
      value: String(onSale),
      icon: ['M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14Z', 'M6.8 10.2 9 12.4l4-4.2'],
    },
    {
      label: '已下架',
      value: String(total - onSale),
      icon: ['M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14Z', 'M6.8 10h6.4'],
    },
  ]
})

/** 查询路由档口、分类和菜品，使用递增序号避免旧路由响应覆盖当前内容。 */
async function loadRecords(): Promise<void> {
  const currentSequence = ++loadSequence
  const currentWindowId = routeWindowId.value
  loading.value = true
  loadError.value = ''
  windowInfo.value = null
  categories.value = []
  products.value = []
  galleryItems.value = []
  galleryError.value = ''
  if (!currentWindowId) {
    loadError.value = '档口地址无效，请从档口列表重新进入。'
    loading.value = false
    return
  }

  try {
    const windows = await listWindows()
    if (currentSequence !== loadSequence) return
    const selectedWindow = windows.find((item) => item.windowId === currentWindowId)
    if (!selectedWindow) {
      throw new Error('未找到当前账号可管理的档口，或该档口已不在你的管理范围内。')
    }
    const [categoryRows, productRows] = await Promise.all([
      listCategories(currentWindowId),
      listProducts(currentWindowId),
    ])
    if (currentSequence !== loadSequence) return
    windowInfo.value = selectedWindow
    categories.value = categoryRows
    products.value = productRows
    galleryItems.value = buildGalleryItems(selectedWindow)
  } catch (error) {
    if (currentSequence !== loadSequence) return
    loadError.value = errorMessage(error, '菜单数据加载失败，请重试。')
  } finally {
    if (currentSequence === loadSequence) loading.value = false
  }
}

/**
 * 清空只属于上一个档口的本地状态。
 *
 * 待上传文件由页面持有，图片上传又使用当前路由档口 ID；若切换档口后不清空，
 * 在档口 A 选好的文件会被上传并绑定到档口 B，属于写错数据。
 * 同时关闭编辑对话框并丢弃上一个档口的待确认动作，避免误操作新档口。
 */
function resetWindowScopedState(): void {
  galleryItems.value = []
  galleryError.value = ''
  productImageFile.value = null
  editingCategory.value = null
  editingProduct.value = null
  categoryDialog.value?.close()
  productDialog.value?.close()
  specLoadSequence++
  specDialog.value?.close()
  specTargetProduct.value = null
  specDrafts.value = []
  specError.value = ''
  confirmOpen.value = false
  pendingAction.value = null
  confirmError.value = ''
}

/** 档口路由参数变化时先清理旧档口状态，再重新读取新档口，不复用旧列表数据。 */
watch(routeWindowId, () => {
  resetWindowScopedState()
  void loadRecords()
})

/** 在所选档口创建分类，并将键盘焦点放在分类名称字段。 */
async function openCategoryForm(record?: ProductCategoryAdmin): Promise<void> {
  // 只读角色即使拿到残留事件也不能打开写表单；后端 403 不是前端的唯一防线。
  if (!canWriteCatalog.value) return
  editingCategory.value = record ?? null
  Object.assign(categoryForm, {
    categoryName: record?.categoryName ?? '',
    sortOrder: record?.sortOrder ?? 0,
    status: record?.status ?? 1,
  })
  categoryError.value = ''
  Object.keys(categoryErrors).forEach((key) => delete categoryErrors[key])
  await nextTick()
  if (!categoryDialog.value?.open) categoryDialog.value?.showModal()
  categoryFirstField.value?.focus()
}

/** 校验分类名称和排序值后提交到当前档口的分类管理接口。 */
async function saveCategory(): Promise<void> {
  // 显式忙碌守卫：重复触发会创建重复分类，不能只依赖按钮禁用。
  if (categoryBusy.value) return
  Object.keys(categoryErrors).forEach((key) => delete categoryErrors[key])
  if (!categoryForm.categoryName.trim()) categoryErrors.categoryName = '请输入分类名称。'
  else if (categoryForm.categoryName.trim().length > 64)
    categoryErrors.categoryName = '分类名称最多 64 个字符。'
  if (!Number.isInteger(categoryForm.sortOrder) || categoryForm.sortOrder < 0) {
    categoryErrors.sortOrder = '排序值必须为大于或等于 0 的整数。'
  }
  const firstError = Object.keys(categoryErrors)[0]
  if (firstError) {
    categoryError.value = '请检查并修正表单中的字段。'
    document.getElementById('category-' + firstError)?.focus()
    return
  }
  const windowId = routeWindowId.value
  if (!windowId) return

  categoryBusy.value = true
  categoryError.value = ''
  const request: CategorySaveRequest = {
    categoryName: categoryForm.categoryName.trim(),
    sortOrder: categoryForm.sortOrder,
    status: categoryForm.status,
  }
  try {
    if (editingCategory.value) {
      await updateCategory(editingCategory.value.categoryId, request)
      notify('分类资料已保存。')
    } else {
      await createCategory(windowId, request)
      notify('分类已创建。')
    }
    categoryDialog.value?.close()
    await loadRecords()
  } catch (error) {
    categoryError.value = errorMessage(error, '保存分类失败，请稍后重试。')
  } finally {
    categoryBusy.value = false
  }
}

/** 在当前档口新建或编辑菜品，并为已存在的菜品准备受控图片替换。 */
async function openProductForm(record?: ProductAdmin): Promise<void> {
  if (!canWriteCatalog.value) return
  editingProduct.value = record ?? null
  productImageFile.value = null
  Object.assign(productForm, {
    categoryId: record?.categoryId ?? null,
    productCode: record?.productCode ?? '',
    productName: record?.productName ?? '',
    description: record?.description ?? '',
    price: record?.price ?? 0,
    saleStatus: record?.saleStatus ?? 1,
    sortOrder: record?.sortOrder ?? 0,
  })
  productError.value = ''
  Object.keys(productErrors).forEach((key) => delete productErrors[key])
  await nextTick()
  if (!productDialog.value?.open) productDialog.value?.showModal()
  productFirstField.value?.focus()
}

/**
 * 打开菜品规格弹窗并拉取当前启用规格。
 *
 * 先记录目标菜品与请求序号再发请求：用户若连续点不同菜品的「规格」，
 * 只有最后一次请求的结果允许写入 specDrafts，避免串单覆盖。
 */
async function openSpecDialog(product: ProductAdmin): Promise<void> {
  if (!canWriteCatalog.value) return
  specTargetProduct.value = product
  specDrafts.value = []
  specError.value = ''
  await nextTick()
  if (!specDialog.value?.open) specDialog.value?.showModal()
  const sequence = ++specLoadSequence
  specLoading.value = true
  try {
    const list = await listProductSpecifications(product.productId)
    if (sequence === specLoadSequence && specTargetProduct.value?.productId === product.productId) {
      specDrafts.value = toSpecDrafts(list)
    }
  } catch (error) {
    if (sequence === specLoadSequence) {
      specError.value = errorMessage(error, '规格加载失败，请稍后重试。')
    }
  } finally {
    if (sequence === specLoadSequence) specLoading.value = false
  }
}

/** 新增规格组（前端与后端一致限制最多 10 组）。 */
function addSpecGroup(): void {
  if (specDrafts.value.length >= 10 || specBusy.value) return
  specDrafts.value.push(createSpecGroupDraft())
}

/** 本地移除组草稿；只有点击保存后才会由服务端软停用该组。 */
function removeSpecGroup(index: number): void {
  if (specBusy.value) return
  specDrafts.value.splice(index, 1)
}

/**
 * 校验并整份提交菜品规格。
 * 成功后后端通过搜索同步 outbox 异步刷新菜品文档，因此提示店主搜索口味稍后同步。
 */
async function saveSpecs(): Promise<void> {
  if (specBusy.value || specLoading.value || !specTargetProduct.value) return
  const target = specTargetProduct.value
  specError.value = ''
  let payload
  try {
    payload = buildSpecSaveRequest(specDrafts.value)
  } catch (error) {
    specError.value = error instanceof Error ? error.message : '请检查规格填写内容。'
    return
  }

  specBusy.value = true
  try {
    await replaceProductSpecifications(target.productId, payload)
    notify('菜品规格已保存，搜索口味稍后自动同步。')
    specDialog.value?.close()
  } catch (error) {
    specError.value = errorMessage(error, '保存规格失败，请稍后重试。')
  } finally {
    specBusy.value = false
  }
}

/** 按后端 DTO 约束校验菜品字段，包括金额最多两位小数。 */
function validateProductForm(): boolean {
  Object.keys(productErrors).forEach((key) => delete productErrors[key])
  if (!productForm.productCode.trim()) productErrors.productCode = '请输入菜品编码。'
  else if (productForm.productCode.trim().length > 64)
    productErrors.productCode = '菜品编码最多 64 个字符。'
  if (!productForm.productName.trim()) productErrors.productName = '请输入菜品名称。'
  else if (productForm.productName.trim().length > 128)
    productErrors.productName = '菜品名称最多 128 个字符。'
  if (productForm.description.length > 500) productErrors.description = '菜品描述最多 500 个字符。'
  if (
    !Number.isFinite(productForm.price) ||
    productForm.price < 0 ||
    productForm.price >= 100000000
  ) {
    productErrors.price = '请输入大于或等于 0 且小于 100000000 的售价。'
  } else if (hasMoreThanTwoDecimalPlaces(productForm.price)) {
    productErrors.price = '售价最多保留两位小数。'
  }
  if (!Number.isInteger(productForm.sortOrder) || productForm.sortOrder < 0) {
    productErrors.sortOrder = '排序值必须为大于或等于 0 的整数。'
  }

  const firstError = Object.keys(productErrors)[0]
  if (!firstError) return true
  productError.value = '请检查并修正表单中的字段。'
  document.getElementById('product-' + firstError)?.focus()
  return false
}

/** 按数字的十进制表示检查小数位，避免二进制浮点误差误拒绝 0.29 等金额。 */
function hasMoreThanTwoDecimalPlaces(value: number): boolean {
  const [mantissa = '0', exponentText = '0'] = value.toString().toLowerCase().split('e')
  const fractionalDigits = mantissa.split('.')[1]?.length ?? 0
  const exponent = Number(exponentText)
  return Math.max(0, fractionalDigits - exponent) > 2
}

/** 先保存菜品资料；若替换图片失败，会说明资料已保存但图片未更新。 */
async function saveProduct(): Promise<void> {
  // 显式忙碌守卫：菜品保存包含上传与绑定两步写操作，重复触发会多传文件并二次绑定。
  if (productBusy.value) return
  if (!validateProductForm()) return
  const windowId = routeWindowId.value
  if (!windowId) return
  productBusy.value = true
  productError.value = ''
  const request: ProductSaveRequest = {
    categoryId: productForm.categoryId,
    productCode: productForm.productCode.trim(),
    productName: productForm.productName.trim(),
    description: productForm.description.trim() || null,
    imageUrl: editingProduct.value?.imageUrl ?? null,
    price: productForm.price,
    saleStatus: productForm.saleStatus,
    sortOrder: productForm.sortOrder,
  }

  try {
    const saved = editingProduct.value
      ? await updateProduct(editingProduct.value.productId, request)
      : await createProduct(windowId, request)

    if (editingProduct.value && productImageFile.value) {
      const imageResult = await replaceProductImage(
        saved.productId,
        windowId,
        productImageFile.value,
      )
      if (!imageResult.success) {
        productError.value = '菜品资料已保存，但图片未更换。' + imageResult.message
        await loadRecords()
        return
      }
    } else if (!editingProduct.value) {
      notify('菜品已创建；如需添加图片，请重新编辑这道菜品。')
    } else {
      notify('菜品资料已保存。')
    }

    productDialog.value?.close()
    await loadRecords()
  } catch (error) {
    productError.value = errorMessage(error, '保存菜品失败，请检查输入后重试。')
  } finally {
    productBusy.value = false
  }
}

/** 上传并绑定菜品图片；明确未绑定时清理文件，不确定时先重新读取菜品状态。 */
async function replaceProductImage(
  productId: number,
  windowId: number,
  file: File,
): Promise<{ success: boolean; message: string }> {
  imageBusy.value = true
  let fileKey: string | null = null
  try {
    const upload = await uploadManagedImage(file, 'PRODUCT_IMAGE', productId)
    fileKey = upload.fileKey
    const updated = await bindProductImage(productId, upload.fileKey)
    if (routeWindowId.value === windowId) {
      products.value = products.value.map((item) => (item.productId === productId ? updated : item))
    }
    productImageFile.value = null
    notify('菜品图片已更新。')
    return { success: true, message: '' }
  } catch (error) {
    // 网络中断或服务端错误不能证明绑定失败；先重新读菜品，避免误删已被绑定的图片。
    if (fileKey && isAmbiguousBindFailure(error)) {
      const bindingState = await reconcileProductImageBinding(productId, windowId, fileKey)
      if (bindingState === 'bound') {
        productImageFile.value = null
        notify('菜品图片已更新，已通过重新读取确认。')
        return { success: true, message: '' }
      }
      if (bindingState === 'unknown') {
        // 避免用户再次提交时重复上传；原文件保留，避免破坏可能已完成的绑定。
        productImageFile.value = null
        return {
          success: false,
          message:
            '图片绑定结果暂时无法确认，本次上传文件已保留以避免误删。请关闭编辑窗口并刷新列表确认图片状态后再操作。',
        }
      }
    }

    let cleanupMessage = ''
    if (fileKey) {
      try {
        await deleteManagedFile(fileKey)
        cleanupMessage = '本次未绑定的上传文件已清理。'
      } catch {
        cleanupMessage = '自动清理未成功，请联系管理员检查文件记录。'
      }
    }
    return {
      success: false,
      message:
        errorMessage(error, '图片上传或绑定失败。') + (cleanupMessage ? ' ' + cleanupMessage : ''),
    }
  } finally {
    imageBusy.value = false
  }
}

/** 上传并绑定档口图片，绑定失败时清理新上传文件并保留当前图片。 */
async function saveGallery(): Promise<void> {
  if (galleryBusy.value) return
  const windowId = routeWindowId.value
  if (!windowId) return
  // 只有地址、没有文件键的旧格式条目无法参与整体替换，必须先移出重新添加。
  if (galleryItems.value.some((item) => !item.fileKey && !item.file)) {
    galleryError.value = '这张图片是旧格式封面，无法直接保存；请先移出，再重新添加图片后保存。'
    return
  }

  galleryBusy.value = true
  galleryError.value = ''
  /** 本次新上传、尚未确认绑定的文件键；失败时按需清理。 */
  const uploadedKeys: string[] = []
  try {
    const keys: string[] = []
    for (const item of galleryItems.value) {
      if (item.fileKey) {
        keys.push(item.fileKey)
        continue
      }
      if (!item.file) continue
      const upload = await uploadManagedImage(item.file, 'WINDOW_IMAGE', windowId)
      uploadedKeys.push(upload.fileKey)
      keys.push(upload.fileKey)
    }

    const updated = await bindWindowImages(windowId, keys)
    if (routeWindowId.value === windowId) {
      windowInfo.value = updated
      galleryItems.value = buildGalleryItems(updated)
    }
    notify(keys.length === 0 ? '档口图片已清空。' : '档口图片已更新。')
  } catch (error) {
    // 写请求超时或服务端异常时，重新读取档口判断绑定是否已经提交；
    // 结果未知时绝不删除可能已被引用的文件。
    if (uploadedKeys.length > 0 && isAmbiguousBindFailure(error)) {
      const bindingState = await reconcileGalleryBinding(windowId, uploadedKeys)
      if (bindingState === 'bound') {
        notify('档口图片已更新，已通过重新读取确认。')
        return
      }
      if (bindingState === 'unknown') {
        galleryError.value =
          '图片保存结果暂时无法确认，本次上传文件已保留以避免误删。请刷新页面确认图片状态后再操作。'
        return
      }
    }
    galleryError.value =
      errorMessage(error, '档口图片保存失败，请稍后重试。') +
      (await cleanupUploadedFiles(uploadedKeys))
  } finally {
    galleryBusy.value = false
  }
}

/**
 * 由档口资料还原图库草稿。
 *
 * 服务端按文件键顺序返回展示地址，这里只做同下标配对，不重排也不补默认图：
 * 顺序就是学生端展示顺序，第一张是封面。
 */
function buildGalleryItems(window: WindowAdmin): GalleryDraftItem[] {
  const keys = window.imageFileKeys ?? []
  const urls = window.imageUrls ?? []
  const items: GalleryDraftItem[] = []
  for (let index = 0; index < keys.length; index += 1) {
    const url = urls[index] ?? ''
    const fileKey = keys[index]
    if (!url || !fileKey) continue
    items.push({ id: 'saved-' + fileKey, fileKey, url: contentUrl(url), file: null })
  }
  // 兼容只有封面地址、没有文件键的老数据：仍然展示，但保存前要求重新上传。
  if (items.length === 0 && window.imageUrl) {
    items.push({
      id: 'legacy-cover',
      fileKey: null,
      url: contentUrl(window.imageUrl),
      file: null,
    })
  }
  return items
}

/** 图库是否有未保存改动：新增文件、顺序变化、增删条目都算。 */
const galleryDirty = computed(() => {
  const current = galleryItems.value
  if (current.some((item) => item.file !== null)) return true
  const savedKeys = windowInfo.value?.imageFileKeys ?? []
  if (current.length !== savedKeys.length) return true
  return current.some((item, index) => item.fileKey !== savedKeys[index])
})

/** 重新读取档口，确认本次上传的文件键是否已经写入图库。 */
async function reconcileGalleryBinding(
  windowId: number,
  uploadedKeys: string[],
): Promise<'bound' | 'not-bound' | 'unknown'> {
  try {
    const refreshedWindows = await listWindows()
    const window = refreshedWindows.find((item) => item.windowId === windowId)
    if (!window) return 'not-bound'
    if (routeWindowId.value === windowId) {
      windowInfo.value = window
      galleryItems.value = buildGalleryItems(window)
    }
    const saved = new Set(window.imageFileKeys ?? [])
    return uploadedKeys.every((key) => saved.has(key)) ? 'bound' : 'not-bound'
  } catch {
    return 'unknown'
  }
}

/** 逐个逻辑删除本次未绑定的上传文件，返回可拼接的中文说明。 */
async function cleanupUploadedFiles(keys: string[]): Promise<string> {
  if (keys.length === 0) return ''
  let failed = 0
  for (const key of keys) {
    try {
      await deleteManagedFile(key)
    } catch {
      failed += 1
    }
  }
  return failed === 0
    ? ' 本次未绑定的上传文件已清理。'
    : ` 有 ${failed} 个未绑定文件清理失败，请联系管理员检查。`
}

/** 判断绑定失败是否可能发生在服务端提交之后，避免把超时误当成确定失败。 */
function isAmbiguousBindFailure(error: unknown): boolean {
  return (
    !(error instanceof ApiError) ||
    error.status === 0 ||
    error.status === 408 ||
    error.status >= 500
  )
}

/** 重新读取当前档口的菜品列表，确认本次文件键是否已经写入图片地址。 */
async function reconcileProductImageBinding(
  productId: number,
  windowId: number,
  fileKey: string,
): Promise<'bound' | 'not-bound' | 'unknown'> {
  try {
    const refreshedProducts = await listProducts(windowId)
    if (routeWindowId.value === windowId) products.value = refreshedProducts
    const product = refreshedProducts.find((item) => item.productId === productId)
    if (!product) return 'not-bound'
    return imageUrlUsesFileKey(product.imageUrl, fileKey) ? 'bound' : 'not-bound'
  } catch {
    return 'unknown'
  }
}

/** 为当前分类或菜品设置待确认的停用/下架动作。 */
function askDeactivate(action: NonNullable<typeof pendingAction.value>): void {
  // 停用分类属于菜单写权限；只读角色仅保留单品下架。
  if (action.kind === 'category' && !canWriteCatalog.value) return
  pendingAction.value = action
  confirmError.value = ''
  confirmOpen.value = true
}

/** 调用对应停用接口，成功后刷新当前档口的分类与菜品列表。 */
async function confirmDeactivate(): Promise<void> {
  const action = pendingAction.value
  if (!action) return
  if (action.kind === 'category' && !canWriteCatalog.value) return
  confirmBusy.value = true
  confirmError.value = ''
  try {
    if (action.kind === 'category') {
      await disableCategory(action.id)
      notify('分类已停用。')
    } else {
      await takeProductOffSale(action.id)
      notify('菜品已下架。')
    }
    confirmOpen.value = false
    pendingAction.value = null
    await loadRecords()
  } catch (error) {
    confirmError.value = errorMessage(error, '操作失败，请稍后重试。')
  } finally {
    confirmBusy.value = false
  }
}

/** 统一错误文案；403 使用菜单维护场景说明，其余复用请求层提示。 */
function errorMessage(error: unknown, fallback: string): string {
  return describeApiError(error, fallback, {
    forbidden: '当前账号无权执行此操作，或档口已超出你的管理范围。',
  })
}

/** 提交期间拦截 Escape，避免请求仍在处理时对话框被意外关闭。 */
function preventCloseWhileBusy(event: Event, busy: boolean): void {
  if (busy) event.preventDefault()
}

/** 将后端返回的图片相对地址转换为浏览器可访问的同源内容地址。 */
function contentUrl(url: string | null): string {
  return imageContentUrl(url)
}

/**
 * 对话框内容延后到页面挂载后再渲染。
 *
 * 分类与菜品对话框里的下拉在控件挂载时就解析 append-to 选择器，而原生 dialog
 * 的子节点先挂载、后插入文档：首帧渲染时 #catalog-category-dialog /
 * #catalog-product-dialog 还不存在于 document，解析失败会丢失浮层并报错。
 * 页面 mounted 时两个对话框已随页面插入文档，此后渲染内部控件即可稳定命中；
 * 对话框此时都是关闭状态，延后一个渲染周期对用户不可见。
 */
const dialogsReady = ref(false)

onMounted(() => {
  // 先放开对话框内容：后续渲染的控件此时已能查到 append-to 目标。
  dialogsReady.value = true
  void loadRecords()
})
onBeforeUnmount(() => {
  loadSequence += 1
  categoryDialog.value?.close()
  productDialog.value?.close()
})
</script>

<style scoped>
/*
 * 菜单管理页私有样式：面包屑、小节标题与菜品缩略图是本页特有构件；
 * 概览卡、面板、表格、状态胶囊、对话框全部复用 src/assets/operations.css，
 * 颜色、圆角、阴影一律引用 --ops-* 令牌。
 */
.ops-breadcrumb {
  display: flex;
  align-items: center;
  gap: 9px;
  margin: 0 0 10px;
  color: var(--ops-muted);
  font-size: 11px;
}

/* 对话框内下拉撑满栅格单元，与相邻输入框同宽。 */
.catalog-dialog-select {
  width: 100%;
}

.ops-breadcrumb a {
  color: var(--ops-primary);
  text-decoration: none;
  transition: color var(--ops-dur-fast) var(--ops-ease);
}

.ops-breadcrumb a:hover {
  color: var(--ops-primary-hover);
  text-decoration: underline;
  text-underline-offset: 3px;
}

.catalog-stats {
  margin-bottom: 16px;
}

/*
 * 小节标题：左侧一枚蜂蜜金图标块，右侧操作按钮。
 * 图标只是版式锚点（aria-hidden），标题层级仍由 h2 承担，不与页面大标题争抢。
 */
.ops-subsection-heading {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 16px;
}

.ops-subsection-heading__copy {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 10px;
}

.ops-subsection-heading__mark {
  display: grid;
  width: 28px;
  height: 28px;
  flex: 0 0 auto;
  place-items: center;
  border-radius: 9px;
  color: var(--ops-honey-strong);
  background: linear-gradient(150deg, var(--ops-surface), var(--ops-honey-soft));
  box-shadow: inset 0 0 0 1px var(--ops-honey-line);
}

.ops-subsection-heading__mark svg {
  width: 15px;
  height: 15px;
  fill: none;
  stroke: currentcolor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.6;
}

.ops-subsection-heading h2 {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  color: var(--ops-ink);
  font-size: 15px;
  font-weight: 600;
  letter-spacing: -0.01em;
}

.ops-subsection-heading .ops-kicker {
  margin-bottom: 4px;
}

.ops-subsection-heading--panel {
  margin: 0;
  padding: 16px 20px;
  border-bottom: 1px solid var(--ops-border-soft);
}

/* 计数胶囊：与表格里的状态标签同一形状语言，数字走等宽字体保证两栏对齐。 */
.ops-count-mark {
  display: inline-grid;
  min-width: 24px;
  height: 20px;
  padding: 0 7px;
  place-items: center;
  border-radius: var(--ops-radius-pill);
  color: var(--ops-muted);
  background: var(--ops-surface-sunken);
  font-family: var(--font-mono);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  font-weight: 500;
  letter-spacing: 0;
}

.ops-menu-section {
  margin-top: 16px;
}

.ops-image-panel {
  display: grid;
  gap: 16px;
  padding: 20px;
}

.ops-image-panel .ops-subsection-heading {
  margin: 0;
}

.ops-dialog-image {
  display: grid;
  gap: 8px;
  padding-top: 2px;
}

/*
 * 菜品缩略图：40px 圆角块，缺图时用蜂蜜金软底的「菜」字占位，
 * 保证每一行首列宽度一致；图片只做识别辅助，不承载状态信息。
 */
.ops-product-cell {
  display: flex;
  align-items: center;
  gap: 10px;
}

.ops-product-cell img,
.ops-product-cell__placeholder {
  display: grid;
  width: 40px;
  height: 40px;
  flex: 0 0 auto;
  overflow: hidden;
  place-items: center;
  border: 1px solid var(--ops-border);
  border-radius: 10px;
  color: var(--ops-muted);
  background: var(--ops-surface-sunken);
  font-size: 11px;
  object-fit: cover;
}

.ops-product-cell__placeholder {
  border-color: var(--ops-honey-line);
  color: var(--ops-honey-strong);
  background: linear-gradient(150deg, var(--ops-surface), var(--ops-honey-soft));
  font-weight: 500;
}

.ops-catalog-heading {
  margin-bottom: 16px;
}

/* 规格弹窗比菜品资料弹窗更宽，内部超长时纵向滚动而不是撑出视口。 */
.ops-dialog.spec-dialog {
  width: min(860px, calc(100vw - 32px));
  max-height: calc(100vh - 48px);
  overflow-y: auto;
}

.spec-vocab {
  padding: 10px 12px;
  border: 1px solid var(--ops-border-soft, var(--ops-border));
  border-radius: 10px;
  background: var(--ops-surface-sunken);
  font-size: 12px;
}

.spec-vocab summary {
  color: var(--ops-ink);
  cursor: pointer;
  font-weight: 600;
}

.spec-vocab__list {
  display: grid;
  gap: 6px;
  margin: 10px 0 2px;
  padding: 0;
  list-style: none;
  color: var(--ops-muted);
  line-height: 1.5;
}

.spec-vocab__list strong {
  display: inline-block;
  min-width: 36px;
  margin-right: 6px;
  color: var(--ops-ink);
}

.spec-group-list {
  display: grid;
  gap: 12px;
}

.spec-group-card {
  display: grid;
  gap: 10px;
  padding: 12px;
  border: 1px solid var(--ops-border);
  border-radius: 10px;
  background: var(--ops-surface);
}

.spec-group-head,
.spec-option-row,
.spec-group-foot {
  display: flex;
  align-items: center;
  gap: 10px;
}

.spec-group-name {
  flex: 1;
}

.spec-required-check {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
  color: var(--ops-ink);
  font-size: 13px;
}

.spec-option-list {
  display: grid;
  gap: 8px;
}

.spec-option-name {
  flex: 2;
}

.spec-option-price {
  flex: 1;
  min-width: 110px;
}

@media (max-width: 760px) {
  .ops-image-panel {
    padding: 16px 14px;
  }

  .ops-subsection-heading--panel {
    padding: 16px 14px 13px;
  }
}

@media (max-width: 520px) {
  .ops-subsection-heading {
    align-items: flex-start;
  }
}
</style>
