import { useEffect, useState } from 'react';
import { FALLBACK_PLAYBOOK } from '@/lib/playbooks';
import { fetchPlaybooks } from '@/services/aiApi';
import { readApiSession } from '@/services/authService';
import { fetchProducts } from '@/services/productApi';
import { getShopifyStatus, listShopifyProducts } from '@/services/shopifyApi';
import { readStorage } from '@/services/storageService';
import { useAppStore } from '@/store/useAppStore';
import type { Offering, Playbook, Product } from '@/types';

interface PlaybookState {
  playbooks: Playbook[];
  suggestedId: string;
  loading: boolean;
}

const FALLBACK_STATE: PlaybookState = { playbooks: [FALLBACK_PLAYBOOK], suggestedId: FALLBACK_PLAYBOOK.id, loading: false };

/** Playbooks rarely change, so keep one answer per business for the session. */
const playbookCache = new Map<string, { playbooks: Playbook[]; suggestedId: string }>();

/**
 * The content playbooks and the one suggested for this business.
 * In the local demo workspace (API offline) only the generic playbook is available.
 */
export function usePlaybooks(businessId: string | undefined): PlaybookState {
  const authMode = useAppStore((state) => state.authMode);
  const [state, setState] = useState<PlaybookState>(() => {
    const cached = businessId ? playbookCache.get(businessId) : undefined;
    return cached ? { ...cached, loading: false } : { ...FALLBACK_STATE, loading: authMode === 'api' };
  });

  useEffect(() => {
    const session = readApiSession();
    if (!businessId || authMode !== 'api' || !session) {
      setState(FALLBACK_STATE);
      return;
    }
    const cached = playbookCache.get(businessId);
    if (cached) {
      setState({ ...cached, loading: false });
      return;
    }
    let cancelled = false;
    setState((previous) => ({ ...previous, loading: true }));
    fetchPlaybooks(session.token, businessId)
      .then((result) => {
        if (cancelled) return;
        const value = result.playbooks.length > 0 ? result : { playbooks: [FALLBACK_PLAYBOOK], suggestedId: FALLBACK_PLAYBOOK.id };
        playbookCache.set(businessId, value);
        setState({ ...value, loading: false });
      })
      .catch(() => {
        if (!cancelled) setState(FALLBACK_STATE);
      });
    return () => {
      cancelled = true;
    };
  }, [authMode, businessId]);

  return state;
}

function fromProduct(product: Product): Offering {
  return {
    source: 'product',
    id: product.id,
    name: product.name,
    category: product.category,
    description: product.description,
    price: product.price > 0 ? product.price : null,
    currency: product.currency || 'INR',
    imageUrl: product.imageUrl,
  };
}

/**
 * Everything the business sells that the AI can feature: the Luma product catalogue
 * (manual and imported products) plus active products synced from a connected Shopify store.
 */
export function useOfferings(businessId: string | undefined): { offerings: Offering[]; loading: boolean } {
  const authMode = useAppStore((state) => state.authMode);
  const [offerings, setOfferings] = useState<Offering[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!businessId) {
      setOfferings([]);
      return;
    }
    const session = readApiSession();
    if (authMode !== 'api' || !session) {
      const local = readStorage<Product[]>(`products:${businessId}`, []);
      setOfferings(local.filter((product) => product.isActive).map(fromProduct));
      return;
    }

    let cancelled = false;
    setLoading(true);
    const catalogue = fetchProducts(session.token, businessId)
      .then((items) => items.filter((product) => product.isActive).map(fromProduct))
      .catch(() => [] as Offering[]);
    const shopify = getShopifyStatus(businessId)
      .then(async (status) => {
        if (!status.connected) return [] as Offering[];
        const list = await listShopifyProducts(businessId, { status: 'ACTIVE', pageSize: 50 });
        return list.items.map<Offering>((item) => ({
          source: 'shopify',
          id: item.id,
          name: item.title,
          category: item.category || item.productType,
          description: item.descriptionText,
          price: item.price > 0 ? item.price : null,
          currency: list.currencyCode || 'USD',
          imageUrl: item.featuredImageUrl ?? '',
        }));
      })
      .catch(() => [] as Offering[]);

    Promise.all([catalogue, shopify])
      .then(([products, shopifyProducts]) => {
        if (!cancelled) setOfferings([...products, ...shopifyProducts]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [authMode, businessId]);

  return { offerings, loading };
}
