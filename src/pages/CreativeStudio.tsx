import { useEffect, useRef, useState } from 'react';
import { Download, Image as ImageIcon, Loader2, Palette, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { PageHeader } from '@/components/ui/PageHeader';
import { Select } from '@/components/ui/Select';
import { StockPhotoPicker } from '@/components/ui/StockPhotoPicker';
import { useAppStore } from '@/store/useAppStore';
import { readApiSession } from '@/services/authService';
import { fetchProducts } from '@/services/productApi';
import { readStorage } from '@/services/storageService';
import type { Product } from '@/types';

const TEMPLATES = [
  { id: 'centered', label: 'Centered product' },
  { id: 'split', label: 'Product left, text right' },
  { id: 'banner', label: 'Hero banner' },
] as const;

type TemplateId = (typeof TEMPLATES)[number]['id'];

const SIZES = [1080, 720] as const;

async function loadImage(src: string): Promise<HTMLImageElement> {
  if (src.startsWith('data:')) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Could not load the image.'));
      img.src = src;
    });
  }
  const response = await fetch(src, { mode: 'cors' });
  if (!response.ok) throw new Error('Could not load the image.');
  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not load the image.'));
    };
    img.src = objectUrl;
  });
}

export function CreativeStudio() {
  const businesses = useAppStore((state) => state.businesses);
  const activeBusinessId = useAppStore((state) => state.activeBusinessId);
  const authMode = useAppStore((state) => state.authMode);
  const business = businesses.find((item) => item.id === activeBusinessId) ?? businesses[0];
  const [products, setProducts] = useState<Product[]>([]);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [template, setTemplate] = useState<TemplateId>('centered');
  const [size, setSize] = useState<number>(1080);
  const [headline, setHeadline] = useState('Fresh picks for you');
  const [subline, setSubline] = useState('Handcrafted with care');
  const [price, setPrice] = useState('');
  const [cta, setCta] = useState('Shop now');
  const [background, setBackground] = useState('#f5f0ff');
  const [accent, setAccent] = useState('#6d4aff');
  const [product, setProduct] = useState<Product | null>(null);
  const [imageUrl, setImageUrl] = useState('');
  const [rendering, setRendering] = useState(false);
  const [error, setError] = useState('');
  const [stockOpen, setStockOpen] = useState(false);

  const apiMode = authMode === 'api';
  const activeProducts = products.filter((item) => item.businessId === business?.id);

  useEffect(() => {
    if (!business) return;
    let cancelled = false;
    const session = readApiSession();
    if (apiMode && session) {
      fetchProducts(session.token, business.id)
        .then((items) => {
          if (!cancelled) setProducts(items);
        })
        .catch(() => {
          if (!cancelled) setProducts([]);
        });
    } else {
      setProducts(readStorage<Product[]>(`products:${business.id}`, []));
    }
    return () => {
      cancelled = true;
    };
  }, [business, apiMode]);

  useEffect(() => {
    if (activeProducts.length > 0 && !product && !imageUrl) {
      setProduct(activeProducts[0]);
      setImageUrl(activeProducts[0].imageUrl);
    }
  }, [activeProducts, product, imageUrl]);

  const handleImageUpload = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setImageUrl(String(reader.result));
    reader.readAsDataURL(file);
  };

  const renderCanvas = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setRendering(true);
    setError('');
    try {
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas is not supported in this browser.');
      canvas.width = size;
      canvas.height = size;
      const s = size;

      // Background
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, s, s);

      // Accent stripe
      ctx.fillStyle = accent;
      ctx.fillRect(0, 0, s, s * 0.06);

      let img: HTMLImageElement | null = null;
      if (imageUrl) {
        try {
          img = await loadImage(imageUrl);
        } catch {
          img = null;
        }
      }

      const drawText = (text: string, x: number, y: number, sizePx: number, color: string, weight = '700', align: CanvasTextAlign = 'left') => {
        ctx.fillStyle = color;
        ctx.font = `${weight} ${sizePx}px system-ui, -apple-system, "Segoe UI", sans-serif`;
        ctx.textAlign = align;
        ctx.textBaseline = 'top';
        ctx.fillText(text, x, y);
      };

      if (template === 'centered') {
        if (img) {
          const maxW = s * 0.55;
          const ratio = Math.min(maxW / img.width, maxW / img.height);
          const w = img.width * ratio;
          const h = img.height * ratio;
          ctx.drawImage(img, (s - w) / 2, s * 0.22, w, h);
        }
        drawText(headline, s / 2, s * 0.08, s * 0.06, '#1f1b3a', '800', 'center');
        drawText(subline, s / 2, s * 0.15, s * 0.032, '#5b5575', '500', 'center');
        if (price) drawText(price, s / 2, s * 0.82, s * 0.07, accent, '800', 'center');
        if (cta) {
          const ctaW = s * 0.32;
          const ctaH = s * 0.07;
          const ctaX = (s - ctaW) / 2;
          const ctaY = s * 0.9;
          ctx.fillStyle = accent;
          ctx.beginPath();
          ctx.roundRect(ctaX, ctaY, ctaW, ctaH, ctaH / 2);
          ctx.fill();
          drawText(cta, s / 2, ctaY + ctaH * 0.22, s * 0.03, '#ffffff', '700', 'center');
        }
      } else if (template === 'split') {
        // left product
        const leftW = s * 0.48;
        if (img) {
          const ratio = Math.min(leftW / img.width, (s * 0.7) / img.height);
          const w = img.width * ratio;
          const h = img.height * ratio;
          ctx.drawImage(img, (leftW - w) / 2, (s - h) / 2, w, h);
        }
        // right text
        const rx = leftW + s * 0.06;
        drawText(headline, rx, s * 0.18, s * 0.055, '#1f1b3a', '800');
        drawText(subline, rx, s * 0.26, s * 0.03, '#5b5575', '500');
        if (price) drawText(price, rx, s * 0.42, s * 0.07, accent, '800');
        if (cta) {
          const ctaW = s * 0.26;
          const ctaH = s * 0.06;
          ctx.fillStyle = accent;
          ctx.beginPath();
          ctx.roundRect(rx, s * 0.55, ctaW, ctaH, ctaH / 2);
          ctx.fill();
          drawText(cta, rx + ctaW / 2, s * 0.55 + ctaH * 0.22, s * 0.026, '#ffffff', '700', 'center');
        }
      } else {
        // banner: product right, headline left big
        if (img) {
          const maxH = s * 0.7;
          const ratio = Math.min((s * 0.42) / img.width, maxH / img.height);
          const w = img.width * ratio;
          const h = img.height * ratio;
          ctx.drawImage(img, s * 0.55, (s - h) / 2, w, h);
        }
        drawText(headline, s * 0.06, s * 0.2, s * 0.07, '#1f1b3a', '800');
        drawText(subline, s * 0.06, s * 0.3, s * 0.032, '#5b5575', '500');
        if (price) drawText(price, s * 0.06, s * 0.42, s * 0.08, accent, '800');
        if (cta) {
          const ctaW = s * 0.24;
          const ctaH = s * 0.06;
          ctx.fillStyle = accent;
          ctx.beginPath();
          ctx.roundRect(s * 0.06, s * 0.56, ctaW, ctaH, ctaH / 2);
          ctx.fill();
          drawText(cta, s * 0.06 + ctaW / 2, s * 0.56 + ctaH * 0.22, s * 0.026, '#ffffff', '700', 'center');
        }
      }

      // Watermark
      drawText('luma.', s * 0.04, s * 0.96, s * 0.024, 'rgba(31,27,58,0.45)', '600');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not render the creative.');
    } finally {
      setRendering(false);
    }
  };

  useEffect(() => {
    void renderCanvas();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `luma-creative-${template}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  return (
    <div>
      <PageHeader
        eyebrow="Creative Studio"
        icon={Palette}
        title="Canvas creative templates"
        description="Compose Instagram-ready creatives from your product images. Pick a template, edit the text, and download a PNG."
      />

      <div className="grid gap-5 xl:grid-cols-[360px_minmax(0,1fr)]">
        <section className="card space-y-4 p-5 sm:p-6">
          <div>
            <label className="label">Product</label>
            <Select
              value={product?.id ?? ''}
              onChange={(event) => {
                const selected = activeProducts.find((item) => item.id === event.target.value) ?? null;
                setProduct(selected);
                if (selected) setImageUrl(selected.imageUrl);
              }}
            >
              <option value="">Choose a product</option>
              {activeProducts.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <label className="label">Or upload an image</label>
            <input
              type="file"
              accept="image/*"
              onChange={(event) => handleImageUpload(event.target.files?.[0])}
              className="input py-2"
            />
            <Button variant="secondary" size="sm" className="mt-2 w-full" onClick={() => setStockOpen(true)}>
              <ImageIcon className="h-4 w-4" aria-hidden="true" />
              Search stock photos
            </Button>
          </div>

          <div>
            <label className="label">Template</label>
            <Select value={template} onChange={(event) => setTemplate(event.target.value as TemplateId)}>
              {TEMPLATES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <label className="label">Canvas size</label>
            <Select value={String(size)} onChange={(event) => setSize(Number(event.target.value))}>
              {SIZES.map((value) => (
                <option key={value} value={value}>
                  {value} × {value}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <label className="label">Headline</label>
            <input className="input" value={headline} onChange={(event) => setHeadline(event.target.value)} maxLength={60} />
          </div>

          <div>
            <label className="label">Subline</label>
            <input className="input" value={subline} onChange={(event) => setSubline(event.target.value)} maxLength={80} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Price</label>
              <input className="input" value={price} onChange={(event) => setPrice(event.target.value)} placeholder="₹1,499" maxLength={20} />
            </div>
            <div>
              <label className="label">CTA</label>
              <input className="input" value={cta} onChange={(event) => setCta(event.target.value)} maxLength={24} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Background</label>
              <input type="color" className="input h-11 p-1" value={background} onChange={(event) => setBackground(event.target.value)} />
            </div>
            <div>
              <label className="label">Accent</label>
              <input type="color" className="input h-11 p-1" value={accent} onChange={(event) => setAccent(event.target.value)} />
            </div>
          </div>

          {error && <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{error}</p>}

          <div className="flex flex-wrap gap-2">
            <Button onClick={() => void renderCanvas()} loading={rendering}>
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Render
            </Button>
            <Button variant="secondary" onClick={handleDownload}>
              <Download className="h-4 w-4" aria-hidden="true" />
              Download PNG
            </Button>
          </div>
          <p className="help">Best results use a product image with the background removed.</p>
        </section>

        <section className="card flex items-center justify-center p-5">
          <canvas ref={canvasRef} className="max-h-[70vh] w-full max-w-full rounded-2xl border border-line bg-surface2" />
        </section>
      </div>

      <StockPhotoPicker
        open={stockOpen}
        onClose={() => setStockOpen(false)}
        initialQuery={business?.category || 'product studio'}
        onSelect={(item) => setImageUrl(item.url)}
      />
    </div>
  );
}
