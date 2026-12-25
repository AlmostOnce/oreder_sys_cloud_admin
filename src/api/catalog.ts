import { apiRequest } from './http.ts'

/** 档口管理接口的返回视图，与后端 WindowAdminVO 保持一致。 */
export interface WindowAdmin {
  windowId: number
  restaurantId: number
  /** 所属餐厅名称，随档口一起返回；餐厅已删除或名称为空时为 null。 */
  restaurantName: string | null
  windowCode: string
  windowName: string
  description: string | null
  sortOrder: number
  location: string | null
  /** 封面地址，等于 imageUrls 的第一张；没有图片时为 null。 */
  imageUrl: string | null
  /**
   * 图库文件键，最多 5 个，与 imageUrls 一一对应，第一张为封面。
   *
   * 保存图库时只能回填文件键，不能把展示地址回填给写接口——服务端按文件键校验归属。
   */
  imageFileKeys: string[] | null
  /** 与文件键一一对应的展示地址；老数据可能为 null。 */
  imageUrls: string[] | null
  status: number
  isOpen: number
  createdAt: string | null
  updatedAt: string | null
}

/** 档口新建/更新 DTO；状态与是否营业是两个不同业务字段。 */
export interface WindowSaveRequest {
  restaurantId: number
  windowCode: string
  windowName: string
  description: string | null
  sortOrder: number
  location: string | null
  imageUrl: string | null
  status: number
  isOpen: number
}

/** 菜品分类管理列表的返回视图。 */
export interface ProductCategoryAdmin {
  categoryId: number
  windowId: number
  categoryName: string
  sortOrder: number
  status: number
  createdAt: string | null
  updatedAt: string | null
}

/** 分类新建/更新 DTO。 */
export interface CategorySaveRequest {
  categoryName: string
  sortOrder: number
  status: number
}

/** 菜品管理列表的返回视图。 */
export interface ProductAdmin {
  productId: number
  windowId: number
  categoryId: number | null
  productCode: string
  productName: string
  description: string | null
  imageUrl: string | null
  price: number
  saleStatus: number
  sortOrder: number
  createdAt: string | null
  updatedAt: string | null
}

/** 菜品新建/更新 DTO。 */
export interface ProductSaveRequest {
  categoryId: number | null
  productCode: string
  productName: string
  description: string | null
  imageUrl: string | null
  price: number
  saleStatus: number
  sortOrder: number
}

/** 读取当前操作者数据范围内的档口列表。 */
export function listWindows(signal?: AbortSignal): Promise<WindowAdmin[]> {
  return apiRequest<WindowAdmin[]>('/products/admin/windows', { signal })
}

/** 新建档口；服务端校验目标餐厅是否属于操作者的数据范围。 */
export function createWindow(request: WindowSaveRequest): Promise<WindowAdmin> {
  return apiRequest<WindowAdmin>('/products/admin/windows', {
    method: 'POST',
    body: request,
  })
}

/** 更新档口资料；服务端再次校验档口与目标餐厅的归属关系。 */
export function updateWindow(windowId: number, request: WindowSaveRequest): Promise<WindowAdmin> {
  return apiRequest<WindowAdmin>('/products/admin/windows/' + windowId, {
    method: 'PUT',
    body: request,
  })
}

/** 停用档口而非物理删除。 */
export function disableWindow(windowId: number): Promise<null> {
  return apiRequest<null>('/products/admin/windows/' + windowId, { method: 'DELETE' })
}

/** 读取指定档口下的全部管理分类。 */
export function listCategories(
  windowId: number,
  signal?: AbortSignal,
): Promise<ProductCategoryAdmin[]> {
  return apiRequest<ProductCategoryAdmin[]>('/products/admin/windows/' + windowId + '/categories', {
    signal,
  })
}

/** 在指定档口内创建分类。 */
export function createCategory(
  windowId: number,
  request: CategorySaveRequest,
): Promise<ProductCategoryAdmin> {
  return apiRequest<ProductCategoryAdmin>('/products/admin/windows/' + windowId + '/categories', {
    method: 'POST',
    body: request,
  })
}

/** 更新分类展示和启用状态。 */
export function updateCategory(
  categoryId: number,
  request: CategorySaveRequest,
): Promise<ProductCategoryAdmin> {
  return apiRequest<ProductCategoryAdmin>('/products/admin/categories/' + categoryId, {
    method: 'PUT',
    body: request,
  })
}

/** 停用分类；接口不会物理删除数据库记录。 */
export function disableCategory(categoryId: number): Promise<null> {
  return apiRequest<null>('/products/admin/categories/' + categoryId, {
    method: 'DELETE',
  })
}

/** 读取指定档口的菜品列表。 */
export function listProducts(windowId: number, signal?: AbortSignal): Promise<ProductAdmin[]> {
  return apiRequest<ProductAdmin[]>('/products/admin/windows/' + windowId + '/products', {
    signal,
  })
}

/** 在指定档口创建菜品。 */
export function createProduct(
  windowId: number,
  request: ProductSaveRequest,
): Promise<ProductAdmin> {
  return apiRequest<ProductAdmin>('/products/admin/windows/' + windowId + '/products', {
    method: 'POST',
    body: request,
  })
}

/** 更新菜品资料，允许通过 saleStatus 恢复在售状态。 */
export function updateProduct(
  productId: number,
  request: ProductSaveRequest,
): Promise<ProductAdmin> {
  return apiRequest<ProductAdmin>('/products/admin/products/' + productId, {
    method: 'PUT',
    body: request,
  })
}

/** 下架菜品而非物理删除。 */
export function takeProductOffSale(productId: number): Promise<null> {
  return apiRequest<null>('/products/admin/products/' + productId, {
    method: 'DELETE',
  })
}

/** 将已有受控上传文件绑定为档口封面；其余图片保留，仍受最多 5 张约束。 */
export function bindWindowImage(windowId: number, fileKey: string): Promise<WindowAdmin> {
  return apiRequest<WindowAdmin>('/products/admin/windows/' + windowId + '/image', {
    method: 'PUT',
    body: { fileKey },
  })
}

/**
 * 完整替换档口图库：数组顺序即展示顺序，第一张为封面，最多 5 张。
 *
 * 传空数组表示清空图库；服务端会校验每个文件键都由当前操作者上传。
 */
export function bindWindowImages(windowId: number, fileKeys: string[]): Promise<WindowAdmin> {
  return apiRequest<WindowAdmin>('/products/admin/windows/' + windowId + '/images', {
    method: 'PUT',
    body: { fileKeys },
  })
}

/** 将已有受控上传文件绑定为菜品图片。 */
export function bindProductImage(productId: number, fileKey: string): Promise<ProductAdmin> {
  return apiRequest<ProductAdmin>('/products/admin/products/' + productId + '/image', {
    method: 'PUT',
    body: { fileKey },
  })
}

/** 后端规格选项视图（ProductSpecificationGroupVO.Option）；BigDecimal 序列化可能为数字或字符串。 */
export interface ProductSpecificationOption {
  optionId: number
  name: string
  additionalPrice: number | string
  sortOrder: number
}

/** 后端规格组视图（ProductSpecificationGroupVO）。 */
export interface ProductSpecificationGroup {
  groupId: number
  name: string
  required: boolean
  sortOrder: number
  options: ProductSpecificationOption[]
}

/**
 * 规格整份替换请求（与后端 ProductSpecificationsSaveRequest 对齐）。
 *
 * 语义为「整份替换启用配置」：不在 groups 中的旧组、不在 options 中的旧选项都会被服务端软停用；
 * 已有组/选项必须带回原 groupId/optionId，省略编号的新项按新建处理（传 null 不触发 @Positive 校验）。
 */
export interface ProductSpecificationsSaveRequest {
  groups: Array<{
    groupId: number | null
    name: string
    required: boolean
    sortOrder: number
    options: Array<{
      optionId: number | null
      name: string
      additionalPrice: number
      sortOrder: number
    }>
  }>
}

/**
 * 读取菜品当前启用的规格组与选项。
 * 后端允许 STALL_MANAGER 与 RESTAURANT_MANAGER 读取；停用配置不会返回。
 */
export function listProductSpecifications(
  productId: number,
  signal?: AbortSignal,
): Promise<ProductSpecificationGroup[]> {
  return apiRequest<ProductSpecificationGroup[]>(
    '/products/admin/products/' + productId + '/specifications',
    { signal },
  )
}

/**
 * 整份替换菜品规格（仅 STALL_MANAGER，服务端校验窗口归属并写审计）。
 * 保存成功后后端通过搜索同步 outbox 异步刷新菜品搜索文档（含口味标签）。
 */
export function replaceProductSpecifications(
  productId: number,
  request: ProductSpecificationsSaveRequest,
): Promise<ProductSpecificationGroup[]> {
  return apiRequest<ProductSpecificationGroup[]>(
    '/products/admin/products/' + productId + '/specifications',
    { method: 'PUT', body: request },
  )
}
