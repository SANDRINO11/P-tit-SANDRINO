import productWebdevKitImg from '../assets/images/product_webdev_kit_1795286135432.jpg';
import productEntrepreneurshipImg from '../assets/images/product_entrepreneurship_guide_1795286134511.jpg';
import productPersonalGrowthImg from '../assets/images/product_personal_growth_1795286135245.jpg';
import serviceWebConsultingImg from '../assets/images/service_web_consulting_1795286134634.jpg';
import shopBannerImg from '../assets/images/shop_banner_learning_resources_1794250357467.jpg';
import domainWebDevImg from '../assets/images/domain_web_dev_workspace_1795209856598.jpg';
import heroLearningImg from '../assets/images/hero_entrepreneurship_learning_1794242222891.jpg';
import heroStudioImg from '../assets/images/hero_sandrino_studio_1795209856367.jpg';
import sandrinoDocsImg from '../assets/images/sandrino_docs_illustration_1795339220389.jpg';

const MEDIA_MAP: Record<string, string> = {
  product_webdev_kit: productWebdevKitImg,
  product_entrepreneurship_guide: productEntrepreneurshipImg,
  product_personal_growth: productPersonalGrowthImg,
  service_web_consulting: serviceWebConsultingImg,
  shop_banner: shopBannerImg,
  domain_web_dev: domainWebDevImg,
  hero_learning: heroLearningImg,
  hero_studio: heroStudioImg,
  sandrino_docs: sandrinoDocsImg,
};

export function resolveMediaUrl(keyOrUrl?: string): string {
  if (!keyOrUrl) return shopBannerImg;
  if (MEDIA_MAP[keyOrUrl]) return MEDIA_MAP[keyOrUrl];
  return keyOrUrl;
}
