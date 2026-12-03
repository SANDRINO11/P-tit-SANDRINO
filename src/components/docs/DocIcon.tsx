import {
  AlertCircle,
  Award,
  BookOpen,
  Briefcase,
  Calculator,
  Calendar,
  ClipboardList,
  FileCheck2,
  FileText,
  GraduationCap,
  Handshake,
  Heart,
  Layers,
  Mail,
  Megaphone,
  Mic,
  Presentation,
  Receipt,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  User,
  UserCheck,
} from 'lucide-react';
import { DocIconKey } from '../../types/sandrino';

interface DocIconProps {
  iconKey: DocIconKey;
  size?: number;
  className?: string;
}

export const DocIcon = ({ iconKey, size = 20, className = '' }: DocIconProps) => {
  switch (iconKey) {
    case 'user-check':
      return <UserCheck size={size} className={className} />;
    case 'sparkles':
      return <Sparkles size={size} className={className} />;
    case 'briefcase':
      return <Briefcase size={size} className={className} />;
    case 'mail':
      return <Mail size={size} className={className} />;
    case 'award':
      return <Award size={size} className={className} />;
    case 'graduation-cap':
      return <GraduationCap size={size} className={className} />;
    case 'trending-up':
      return <TrendingUp size={size} className={className} />;
    case 'megaphone':
      return <Megaphone size={size} className={className} />;
    case 'receipt':
      return <Receipt size={size} className={className} />;
    case 'calculator':
      return <Calculator size={size} className={className} />;
    case 'file-check':
      return <FileCheck2 size={size} className={className} />;
    case 'presentation':
      return <Presentation size={size} className={className} />;
    case 'layers':
      return <Layers size={size} className={className} />;
    case 'clipboard':
      return <ClipboardList size={size} className={className} />;
    case 'alert-circle':
      return <AlertCircle size={size} className={className} />;
    case 'shield-check':
      return <ShieldCheck size={size} className={className} />;
    case 'calendar':
      return <Calendar size={size} className={className} />;
    case 'handshake':
      return <Handshake size={size} className={className} />;
    case 'heart':
      return <Heart size={size} className={className} />;
    case 'book-open':
      return <BookOpen size={size} className={className} />;
    case 'mic':
      return <Mic size={size} className={className} />;
    case 'user':
      return <User size={size} className={className} />;
    case 'file-text':
    default:
      return <FileText size={size} className={className} />;
  }
};
