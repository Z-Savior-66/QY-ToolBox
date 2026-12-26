import {
  Binary,
  Boxes,
  CodeXml,
  FileCode,
  FileCode2,
  FileDigit,
  Hash,
  KeyRound,
  Link,
  Lock,
  Shield,
  ShieldCheck,
  Text,
  Type,
  Unlink,
} from 'lucide-vue-next'
import type { Component } from 'vue'

export interface SecurityFeature {
  key: string
  labelKey: string
  icon: Component
}

export const SECURITY_FEATURES: SecurityFeature[] = [
  { key: 'md5', labelKey: 'security.md5', icon: Hash },
  { key: 'sha256', labelKey: 'security.sha256', icon: ShieldCheck },
  { key: 'base64', labelKey: 'security.base64', icon: FileCode },
  { key: 'url', labelKey: 'security.url', icon: Link },
  { key: 'aes', labelKey: 'security.aes', icon: Lock },
  { key: 'base64Decode', labelKey: 'security.base64Decode', icon: FileCode2 },
  { key: 'urlDecode', labelKey: 'security.urlDecode', icon: Unlink },
  { key: 'utf8Encode', labelKey: 'security.utf8Encode', icon: Type },
  { key: 'utf8Decode', labelKey: 'security.utf8Decode', icon: Text },
  { key: 'sha1', labelKey: 'security.sha1', icon: Shield },
  { key: 'sha512', labelKey: 'security.sha512', icon: ShieldCheck },
  { key: 'sha3', labelKey: 'security.sha3', icon: ShieldCheck },
  { key: 'blake3', labelKey: 'security.blake3', icon: Boxes },
  { key: 'md2', labelKey: 'security.md2', icon: Hash },
  { key: 'textEncoding', labelKey: 'security.textEncoding', icon: FileDigit },
  { key: 'rsa', labelKey: 'security.rsa', icon: KeyRound },
  { key: 'unicode', labelKey: 'security.unicode', icon: Binary },
  { key: 'htmlEntity', labelKey: 'security.htmlEntity', icon: CodeXml },
]
