import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const jsonResponse = (status: number, body: Record<string, string>) => new Response(JSON.stringify(body), {
  status,
  headers: { ...corsHeaders, 'Content-Type': 'application/json' },
})

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return jsonResponse(405, { error: 'Méthode non autorisée.' })

  const authorization = request.headers.get('Authorization')
  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!authorization || !supabaseUrl || !anonKey || !serviceRoleKey) {
    return jsonResponse(401, { error: 'Authentification ou configuration serveur manquante.' })
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
  })
  const { data: userData, error: userError } = await userClient.auth.getUser()
  if (userError || !userData.user) return jsonResponse(401, { error: 'Session invalide.' })

  const { data: requester, error: requesterError } = await userClient
    .from('profiles')
    .select('role')
    .eq('id', userData.user.id)
    .maybeSingle()
  if (requesterError) {
    console.error('Échec de lecture du profil demandeur:', requesterError)
    return jsonResponse(500, { error: 'Impossible de vérifier le rôle. Vérifiez la configuration Supabase et le profil utilisateur.' })
  }
  if (requester?.role !== 'admin') {
    return jsonResponse(403, { error: 'Le profil lié à cette session n’a pas le rôle admin dans public.profiles.' })
  }
  const adminClient = createClient(supabaseUrl, serviceRoleKey)

  let userId: string
  try {
    const body = await request.json() as { userId?: unknown }
    if (typeof body.userId !== 'string') return jsonResponse(400, { error: 'Identifiant de compte invalide.' })
    userId = body.userId
  } catch {
    return jsonResponse(400, { error: 'Requête invalide.' })
  }

  if (userId === userData.user.id) return jsonResponse(400, { error: 'Vous ne pouvez pas supprimer votre propre compte.' })

  const { data: target, error: targetError } = await userClient
    .from('profiles')
    .select('protected_admin')
    .eq('id', userId)
    .maybeSingle()
  if (targetError) {
    console.error('Échec de lecture du compte cible:', targetError)
    return jsonResponse(500, { error: 'Impossible de vérifier le compte cible. Actualisez la liste et vérifiez les permissions Supabase.' })
  }
  if (!target) return jsonResponse(404, { error: 'Compte introuvable.' })
  if (target.protected_admin) return jsonResponse(403, { error: 'Le compte administrateur principal est protégé.' })

  const { error: transferError } = await adminClient.rpc('transfer_storage_ownership', {
    p_source_user_id: userId,
    p_destination_user_id: userData.user.id,
  })
  if (transferError) {
    console.error('Échec du transfert des fichiers Storage:', transferError)
    return jsonResponse(500, { error: 'Impossible de transférer les fichiers associés à ce compte.' })
  }

  const { error: deleteError } = await adminClient.auth.admin.deleteUser(userId)
  if (deleteError) return jsonResponse(500, { error: deleteError.message })
  return jsonResponse(200, { message: 'Compte supprimé.' })
})