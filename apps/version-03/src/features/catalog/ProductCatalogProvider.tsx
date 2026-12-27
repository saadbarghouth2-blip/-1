import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  brands as fallbackBrands,
  catalogGroups as baseCatalogGroups,
  getBrandEntryPrice,
  hasFixedPrice,
  isOfferProduct,
  productSizeOptions,
  products as fallbackProducts,
  type BrandSummary,
  type CatalogGroupDefinition,
  type CatalogGroupId,
  type Product,
  type ProductSize,
  type ProductSizeOption,
} from '../../data/products';
import { isSupabaseConfigured } from '../../lib/supabaseConfig';
import { listPublishedProducts } from '../../services/productAdmin';
import {
  CITY_PREFERENCE_KEY,
  enabledDeliveryCities,
  isProductAvailableInCity,
  suggestDeliveryCity,
} from '../../lib/cityDelivery';
import { DELIVERY_CITY_OPTIONS, type DeliveryCity } from '../../lib/deliveryRules';

type ProductCatalogContextValue = {
  /** Regular catalog products. Offers are deliberately kept out of this list. */
  products: Product[];
  offerProducts: Product[];
  brands: BrandSummary[];
  catalogGroups: CatalogGroupDefinition[];
  isLoading: boolean;
  isFallback: boolean;
  error: string | null;
  refreshProducts: () => Promise<void>;
  getProductById: (id: string) => Product | undefined;
  getProductsByBrand: (brand: string) => Product[];
  getCatalogProductsByGroup: (group: CatalogGroupId) => Product[];
  getProductSizeOptionsByGroup: (group: CatalogGroupId) => Array<ProductSizeOption & { count: number }>;
  searchProducts: (query: string) => Product[];
  getRelatedProducts: (productId: string, limit?: number) => Product[];
  getCatalogGroupBySlug: (slug: string) => CatalogGroupDefinition | undefined;
  getCatalogGroupById: (groupId: CatalogGroupId) => CatalogGroupDefinition | undefined;
  selectedCity: DeliveryCity | null;
  isCityPreferenceReady: boolean;
  cityLocationStatus: 'checking' | 'matched' | 'unavailable';
  setSelectedCity: (city: DeliveryCity) => void;
  clearSelectedCity: () => void;
  availableCities: typeof DELIVERY_CITY_OPTIONS;
  suggestCityFromDevice: () => Promise<DeliveryCity | null>;
};

const ProductCatalogContext = createContext<ProductCatalogContextValue | undefined>(undefined);

function firstDefined<T>(values: Array<T | undefined>) {
  return values.find((value) => value !== undefined);
}

function buildBrands(products: Product[]) {
  const byBrand = new Map<string, Product[]>();
  products.forEach((product) => {
    const collection = byBrand.get(product.brandId) ?? [];
    collection.push(product);
    byBrand.set(product.brandId, collection);
  });

  return Array.from(byBrand.entries())
    .map(([id, brandProducts]) => {
      const firstProduct = brandProducts[0];
      return {
        id,
        name: firstProduct.brand,
        nameAr: firstProduct.brandAr,
        logo: firstDefined(brandProducts.map((product) => product.image))
          ?? fallbackBrands.find((brand) => brand.id === id)?.logo,
      } satisfies BrandSummary;
    })
    .sort((left, right) => left.name.localeCompare(right.name));
}

function buildCatalogGroups(products: Product[]) {
  return baseCatalogGroups.map((group) => ({
    ...group,
    count: products.filter((product) => product.catalogGroup === group.id).length,
  }));
}

function getCatalogGroupIdForSize(size: ProductSize): CatalogGroupId {
  if (size === '200ml') {
    return '200ml';
  }

  if (size === '330ml') {
    return '330ml';
  }

  return 'over-330ml';
}

function normalizeProducts(products: Product[]) {
  return products
    .filter((product) => Boolean(product.image))
    .sort((left, right) => left.catalogOrder - right.catalogOrder);
}

export function ProductCatalogProvider({ children }: { children: ReactNode }) {
  const isRemoteCatalogConfigured = isSupabaseConfigured();
  // Do not momentarily present bundled products as the current catalogue while
  // a configured store is fetching the authoritative published catalogue.
  const [allProducts, setAllProducts] = useState<Product[]>(() => (
    isRemoteCatalogConfigured ? [] : fallbackProducts
  ));
  const [isLoading, setIsLoading] = useState(isRemoteCatalogConfigured);
  const [isFallback, setIsFallback] = useState(!isRemoteCatalogConfigured);
  const [error, setError] = useState<string | null>(null);
  const [selectedCity, setSelectedCityState] = useState<DeliveryCity | null>(null);
  const [isCityPreferenceReady, setCityPreferenceReady] = useState(false);
  const [cityLocationStatus, setCityLocationStatus] = useState<'checking' | 'matched' | 'unavailable'>('checking');
  const citySelectionVersion = useRef(0);
  const locationRequestVersion = useRef(0);

  useEffect(() => {
    const savedCity = window.localStorage.getItem(CITY_PREFERENCE_KEY) as DeliveryCity | null;
    if (savedCity && DELIVERY_CITY_OPTIONS.some((city) => city.id === savedCity)) {
      setSelectedCityState(savedCity);
      setCityPreferenceReady(true);
    } else {
      setCityPreferenceReady(true);
    }
  }, []);

  const setSelectedCity = useCallback((city: DeliveryCity) => {
    citySelectionVersion.current += 1;
    setSelectedCityState(city);
    setCityLocationStatus('unavailable');
    window.localStorage.setItem(CITY_PREFERENCE_KEY, city);
  }, []);

  const clearSelectedCity = useCallback(() => {
    citySelectionVersion.current += 1;
    setSelectedCityState(null);
    setCityLocationStatus('unavailable');
    window.localStorage.removeItem(CITY_PREFERENCE_KEY);
  }, []);

  const suggestCityFromDevice = useCallback(() => new Promise<DeliveryCity | null>((resolve, reject) => {
    const requestVersion = ++locationRequestVersion.current;
    const selectionVersion = citySelectionVersion.current;
    if (!navigator.geolocation) {
      setCityLocationStatus('unavailable');
      resolve(null);
      return;
    }
    setCityLocationStatus('checking');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        // A later request or a deliberate city choice takes precedence over
        // this asynchronous result, including after clearing the selection.
        if (requestVersion !== locationRequestVersion.current) { resolve(null); return; }
        if (selectionVersion !== citySelectionVersion.current) {
          setCityLocationStatus('unavailable');
          resolve(null);
          return;
        }
        const city = suggestDeliveryCity(position.coords.latitude, position.coords.longitude);
        if (city) {
          setSelectedCity(city);
          setCityLocationStatus('matched');
        } else {
          setCityLocationStatus('unavailable');
        }
        resolve(city);
      },
      (error) => {
        if (requestVersion === locationRequestVersion.current) setCityLocationStatus('unavailable');
        reject(error);
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 },
    );
  }), [setSelectedCity]);

  useEffect(() => {
    if (!isCityPreferenceReady) return;
    void suggestCityFromDevice().catch(() => undefined);
  }, [isCityPreferenceReady, suggestCityFromDevice]);

  const refreshProducts = useCallback(async () => {
    if (!isSupabaseConfigured()) {
      setAllProducts(fallbackProducts);
      setIsFallback(true);
      setError(null);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    try {
      const remoteProducts = await listPublishedProducts();
      if (remoteProducts.length === 0) {
        setAllProducts(fallbackProducts);
        setIsFallback(true);
        setError(null);
        return;
      }

      setAllProducts(normalizeProducts(remoteProducts));
      setIsFallback(false);
      setError(null);
    } catch (nextError) {
      setAllProducts(fallbackProducts);
      setIsFallback(true);
      setError(nextError instanceof Error ? nextError.message : 'Unable to load products.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshProducts();
  }, [refreshProducts]);

  const value = useMemo<ProductCatalogContextValue>(() => {
    const cityScopedProducts = allProducts.filter((product) => isProductAvailableInCity(product, selectedCity));
    const products = cityScopedProducts.filter((product) => !isOfferProduct(product));
    const offerProducts = cityScopedProducts.filter(isOfferProduct);
    const availableCityIds = DELIVERY_CITY_OPTIONS.filter((city) => (
      city.enabled || allProducts.some((product) => isProductAvailableInCity(product, city.id))
    )).map((city) => city.id);
    const availableCities = DELIVERY_CITY_OPTIONS.filter((city) => availableCityIds.includes(city.id));
    const brands = buildBrands(products);
    const catalogGroups = buildCatalogGroups(products);

    // Keep direct offer detail pages working, while excluding offers from every
    // general catalog selector below.
    const getProductById = (id: string) => cityScopedProducts.find((product) => product.id === id);
    const getProductsByBrand = (brand: string) => {
      const normalized = brand.trim().toLowerCase();
      return products.filter((product) => (
        product.brand.toLowerCase() === normalized || product.brandId === normalized
      ));
    };
    const getCatalogProductsByGroup = (group: CatalogGroupId) =>
      products.filter((product) => product.catalogGroup === group);
    const getProductSizeOptionsByGroup = (group: CatalogGroupId) =>
      productSizeOptions.reduce<Array<ProductSizeOption & { count: number }>>((collection, option) => {
        const count = products.filter((product) => (
          product.catalogGroup === group && product.size === option.id
        )).length;

        if (count > 0) {
          collection.push({ ...option, count });
        }

        return collection;
      }, []);
    const searchProducts = (query: string) => {
      const needle = query.trim().toLowerCase();
      if (!needle) {
        return products;
      }

      return products.filter((product) => (
        product.name.ar.toLowerCase().includes(needle) ||
        product.name.en.toLowerCase().includes(needle) ||
        product.brand.toLowerCase().includes(needle) ||
        product.brandAr.toLowerCase().includes(needle)
      ));
    };
    const getRelatedProducts = (productId: string, limit = 4) => {
      const product = getProductById(productId);
      if (!product) {
        return [];
      }

      return products
        .filter((candidate) => candidate.id !== productId)
        .sort((left, right) => {
          const rightBrandMatch = Number(right.brandId === product.brandId);
          const leftBrandMatch = Number(left.brandId === product.brandId);
          if (rightBrandMatch !== leftBrandMatch) {
            return rightBrandMatch - leftBrandMatch;
          }

          const rightGroupMatch = Number(right.catalogGroup === product.catalogGroup);
          const leftGroupMatch = Number(left.catalogGroup === product.catalogGroup);
          if (rightGroupMatch !== leftGroupMatch) {
            return rightGroupMatch - leftGroupMatch;
          }

          return left.catalogOrder - right.catalogOrder;
        })
        .slice(0, limit);
    };

    return {
      products,
      offerProducts,
      brands,
      catalogGroups,
      isLoading,
      isFallback,
      error,
      refreshProducts,
      getProductById,
      getProductsByBrand,
      getCatalogProductsByGroup,
      getProductSizeOptionsByGroup,
      searchProducts,
      getRelatedProducts,
      getCatalogGroupBySlug: (slug) => catalogGroups.find((group) => group.slug === slug),
      getCatalogGroupById: (groupId) => catalogGroups.find((group) => group.id === groupId),
      selectedCity,
      isCityPreferenceReady,
      cityLocationStatus,
      setSelectedCity,
      clearSelectedCity,
      availableCities: availableCities.length > 0 ? availableCities : enabledDeliveryCities(),
      suggestCityFromDevice,
    };
  }, [allProducts, cityLocationStatus, clearSelectedCity, error, isCityPreferenceReady, isFallback, isLoading, refreshProducts, selectedCity, setSelectedCity, suggestCityFromDevice]);

  return (
    <ProductCatalogContext.Provider value={value}>
      {children}
    </ProductCatalogContext.Provider>
  );
}

export function useProductCatalog() {
  const context = useContext(ProductCatalogContext);
  if (!context) {
    throw new Error('useProductCatalog must be used within ProductCatalogProvider.');
  }

  return context;
}

export { getBrandEntryPrice, getCatalogGroupIdForSize, hasFixedPrice, productSizeOptions };
