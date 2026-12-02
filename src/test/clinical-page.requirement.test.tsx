import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
const f=vi.hoisted(()=>({allowed:true,save:vi.fn(),invalidate:vi.fn()}));
vi.mock('@tanstack/react-start',()=>({useServerFn:(fn:unknown)=>fn}));
vi.mock('@/components/central/workspace',()=>({workspaceOptions:{queryKey:['workspace']},WorkspaceShell:({children}:{children:React.ReactNode})=>children}));
vi.mock('@/components/central/platform',()=>({Empty:({title}:{title:string})=><p>{title}</p>}));
vi.mock('@/lib/clinical.functions',()=>({getClinical:vi.fn(),getRecord:vi.fn(),saveResponse:f.save,saveTemplate:vi.fn(),saveClinicalEntry:vi.fn(),setOwnClinicalAccess:vi.fn(),uploadClinicalDocument:vi.fn(),getDocumentUrl:vi.fn()}));
vi.mock('@tanstack/react-query',()=>({queryOptions:(o:unknown)=>o,useQueryClient:()=>({invalidateQueries:f.invalidate}),useSuspenseQuery:({queryKey}:{queryKey:string[]})=>({data:queryKey[0]==='workspace'?{memberships:[{tenant_id:'t',active:true,tenants:{status:'active',name:'Empresa'}}]}:{allowed:f.allowed,enabled:true,isOwner:false,branches:[{id:'b',name:'Centro',read:true,write:true,active:true}],clients:[{id:'c',name:'Clara'}],professionals:[],templates:[{id:'m',name:'Inicial',active:true,questions:[{id:'q',label:'Há alergias?',type:'yes_no',required:true,options:[]}]}]}}),useQuery:()=>({data:{responses:[],entries:[],documents:[],visits:[]},isPending:false})}));
import { ClinicalPage } from '@/components/central/clinical';
afterEach(()=>{cleanup();vi.clearAllMocks();f.allowed=true;});
describe('Somente pessoas autorizadas consultam dados clínicos',()=>{
 it('Uma funcionária sem autorização clínica não pode abrir prontuários na tela',()=>{f.allowed=false;render(<ClinicalPage/>);expect(screen.getByText('Prontuários indisponíveis')).toBeInTheDocument();expect(screen.queryByRole('button',{name:'Abrir prontuário'})).not.toBeInTheDocument();});
});
describe('Anamneses exigem as respostas obrigatórias',()=>{
 it('Uma pessoa autorizada vê a pergunta obrigatória e não salva enquanto a deixa vazia',()=>{render(<ClinicalPage/>);fireEvent.click(screen.getByRole('button',{name:'Abrir prontuário'}));fireEvent.click(screen.getByRole('button',{name:'Aplicar anamnese'}));fireEvent.click(screen.getByRole('button',{name:/^Salvar$/}));expect(screen.getByRole('alert')).toHaveTextContent('Responda: Há alergias?');expect(f.save).not.toHaveBeenCalled();});
});
