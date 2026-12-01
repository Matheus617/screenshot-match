import { createFileRoute } from '@tanstack/react-router';
import { AuthForm } from '@/components/central/auth-form';
import { pageHead } from '@/lib/central.schemas';
export const Route=createFileRoute('/auth')({head:()=>pageHead('Entrar','Acesso individual e seguro ao Sistema Central.'),component:AuthForm});
