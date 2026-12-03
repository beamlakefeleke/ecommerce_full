import { api, type Query } from "@/lib/api/client";

// ---- types ----

export type CategoryNode = {
  id: number;
  name: string;
  parent_id: number;
  module_id: number | null;
  image: string | null;
  icon: string | null;
  position: number;
  depth: number;
  status: boolean;
  featured: boolean;
  children: CategoryNode[];
};

export type Zone = {
  id: number;
  name: string;
  status: boolean;
  minimum_shipping_charge: number;
  per_km_shipping_charge: number;
  coordinates: { type: string; coordinates: number[][][] } | null;
};

export type ModuleRow = {
  id: number;
  module_name: string;
  module_type: string;
  slug: string | null;
  thumbnail: string | null;
  icon: string | null;
  status: boolean;
  position: number;
  supports_cart: boolean;
  inquiry_only: boolean;
  supports_variants: boolean;
  supports_returns: boolean;
  return_days: number;
  requires_vehicle_class: boolean;
  item_approval_required: boolean;
};

export type AttributeRow = {
  id: number;
  code: string;
  name: string;
  type: string;
  module_id: number | null;
  unit: string | null;
  options: string[];
  is_filterable: boolean;
  is_variant_axis: boolean;
  status: boolean;
};

export type BrandRow = {
  id: number;
  name: string;
  slug: string;
  logo: string | null;
  module_id: number | null;
  status: boolean;
};

export type VehicleClassRow = {
  id: number;
  code: string;
  name: string;
  rank: number;
  max_weight_kg: number | null;
  base_fare: number;
  per_km_fare: number;
  minimum_fare: number;
  status: boolean;
};

export type DmVehicleRow = {
  id: number;
  type: string;
  vehicle_class_id: number | null;
  extra_charges: number;
  starting_coverage_area: number;
  maximum_coverage_area: number;
  status: boolean;
};

export type DocumentTypeRow = {
  id: number;
  code: string;
  name: string;
  owner_type: "vendor" | "delivery_man";
  module_id: number | null;
  is_required: boolean;
  has_expiry: boolean;
  has_number: boolean;
  status: boolean;
};

// ---- api ----

export const catalogApi = {
  // categories
  tree: (moduleId?: number) =>
    api.get<CategoryNode[]>("/admin/categories/tree", { module_id: moduleId } as Query),
  createCategory: (body: Record<string, unknown>) =>
    api.post<{ id: number; message: string }>("/admin/categories", body),
  updateCategory: (id: number, body: Record<string, unknown>) =>
    api.put<{ message: string }>(`/admin/categories/${id}`, body),
  moveCategory: (id: number, parentId: number) =>
    api.put<{ message: string }>(`/admin/categories/${id}/move`, { parent_id: parentId }),
  deleteCategory: (id: number) =>
    api.delete<{ message: string }>(`/admin/categories/${id}`),
  setCategoryAttributes: (id: number, attributes: { attribute_id: number; is_required?: boolean; position?: number }[]) =>
    api.put<{ message: string }>(`/admin/categories/${id}/attributes`, { attributes }),
  categoryAttributes: (id: number) =>
    api.get<{ attribute_id: number; name: string; type: string; is_required: boolean; position: number }[]>(`/admin/categories/${id}/attributes`),

  // zones
  zones: () => api.get<Zone[]>("/admin/zones"),
  createZone: (body: { name: string; coordinates: number[][]; minimum_shipping_charge?: number; per_km_shipping_charge?: number }) =>
    api.post<{ message: string; id: number }>("/admin/zones", body),
  updateZoneCoverage: (id: number, coordinates: number[][]) =>
    api.put<{ message: string }>(`/admin/zones/${id}/coverage`, { coordinates }),

  // modules
  modules: () => api.get<ModuleRow[]>("/admin/modules"),
  upsertModule: (body: Record<string, unknown>) => api.post<{ message: string; id: number }>("/admin/modules", body),

  // attributes
  attributes: (moduleId?: number) =>
    api.get<AttributeRow[]>("/admin/attributes", { module_id: moduleId } as Query),
  upsertAttribute: (body: Record<string, unknown>) => api.post<{ message: string; id: number }>("/admin/attributes", body),
  deleteAttribute: (id: number) => api.delete<{ message: string }>(`/admin/attributes/${id}`),

  // brands
  brands: (moduleId?: number) =>
    api.get<BrandRow[]>("/admin/brands", { module_id: moduleId } as Query),
  upsertBrand: (body: Record<string, unknown>) => api.post<{ message: string; id: number }>("/admin/brands", body),
  deleteBrand: (id: number) => api.delete<{ message: string }>(`/admin/brands/${id}`),

  // vehicle classes
  vehicleClasses: () => api.get<VehicleClassRow[]>("/admin/vehicle-classes"),
  upsertVehicleClass: (body: Record<string, unknown>) => api.post<{ message: string; id: number }>("/admin/vehicle-classes", body),

  // dm vehicles
  dmVehicles: () => api.get<DmVehicleRow[]>("/admin/dm-vehicles"),
  upsertDmVehicle: (body: Record<string, unknown>) => api.post<{ message: string; id: number }>("/admin/dm-vehicles", body),

  // document types
  documentTypes: () => api.get<DocumentTypeRow[]>("/admin/document-types"),
  upsertDocumentType: (body: Record<string, unknown>) => api.post<{ message: string; id: number }>("/admin/document-types", body)
};
