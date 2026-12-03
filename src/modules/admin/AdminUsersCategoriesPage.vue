<script setup>
import { computed, reactive, ref } from 'vue'
import { useEventWorkspaceStore } from '@/stores/eventWorkspace'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'
import { useConfirmStore } from '@/stores/confirm'
import { Trash2, UserPlus, X, CheckCircle2, Lock, Pencil, Search } from 'lucide-vue-next'

const store = useEventWorkspaceStore()
const authStore = useAuthStore()
const toast = useToastStore()
const confirmStore = useConfirmStore()

const newCat = ref('')
const editingCategory = ref(null)
const catForm = reactive({ name: '', description: '', is_active: true })
const savingCategory = ref(false)

const userSearch = ref('')
const roleFilter = ref('all')

const showUserModal = ref(false)
const editingUserId = ref('')
const savingUser = ref(false)
const form = reactive({
  role: 'organizer',
  organization_name: '',
  full_name: '',
  email: '',
  phone: '',
  password: '',
  plan: 'pro_monthly',
  duration_days: 30
})

const filteredUsers = computed(() => {
  const q = userSearch.value.trim().toLowerCase()
  return (store.adminUsers || []).filter((u) => {
    if (roleFilter.value !== 'all' && u.role !== roleFilter.value) return false
    if (!q) return true
    return [u.full_name, u.name, u.email, u.phone, u.role]
      .filter(Boolean)
      .some((v) => String(v).toLowerCase().includes(q))
  })
})

async function addCategory() {
  if (!newCat.value.trim()) {
    toast.error('Nama kategori wajib diisi.')
    return
  }
  try {
    await store.createCategory({ name: newCat.value.trim() })
    newCat.value = ''
    toast.success('Kategori baru ditambahkan.')
  } catch (err) {
    toast.error(err?.message || 'Gagal menambahkan kategori baru.')
  }
}

function openEditCategory(cat) {
  editingCategory.value = cat
  catForm.name = cat.name || ''
  catForm.description = cat.description || ''
  catForm.is_active = cat.is_active !== false
}

async function saveCategoryEdit() {
  if (!editingCategory.value) return
  if (catForm.name.trim().length < 2) {
    toast.error('Nama kategori minimal 2 karakter.')
    return
  }
  savingCategory.value = true
  try {
    await store.updateCategory(editingCategory.value.id, {
      name: catForm.name.trim(),
      description: catForm.description.trim() || undefined,
      is_active: Boolean(catForm.is_active)
    })
    toast.success(`Kategori "${catForm.name.trim()}" diperbarui.`)
    editingCategory.value = null
  } catch (err) {
    toast.error(err?.message || 'Gagal memperbarui kategori.')
  } finally {
    savingCategory.value = false
  }
}

async function removeCategory(cat) {
  const ok = await confirmStore.open({
    title: 'Hapus Kategori Event',
    message: `Hapus kategori "${cat.name}"? Event yang sudah dibuat tidak akan terhapus.`,
    confirmText: 'Ya, Hapus Kategori',
    variant: 'danger'
  })
  if (!ok) return
  try {
    await store.deleteCategory(cat.id)
    toast.info(`Kategori "${cat.name}" dihapus.`)
  } catch (err) {
    toast.error(err?.message || 'Gagal menghapus kategori.')
  }
}

function openCreateUserModal() {
  editingUserId.value = ''
  form.role = 'organizer'
  form.organization_name = ''
  form.full_name = ''
  form.email = ''
  form.phone = ''
  form.password = ''
  form.plan = 'pro_monthly'
  form.duration_days = 30
  showUserModal.value = true
}

function openEditUserModal(u) {
  editingUserId.value = u.id
  form.role = u.role || 'customer'
  form.organization_name = ''
  form.full_name = u.full_name || u.name || ''
  form.email = u.email || ''
  form.phone = u.phone || ''
  form.password = ''
  form.plan = u.subscription?.plan || 'pro_monthly'
  form.duration_days = u.subscription?.days_remaining || 30
  showUserModal.value = true
}

async function handleSaveUser() {
  if (form.full_name.trim().length < 2) {
    toast.error('Nama lengkap minimal 2 karakter.')
    return
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
    toast.error('Format email tidak valid.')
    return
  }
  if (!editingUserId.value && form.password.trim().length < 6) {
    toast.error('Password awal minimal 6 karakter.')
    return
  }
  if (editingUserId.value && form.password && form.password.trim().length < 6) {
    toast.error('Password baru minimal 6 karakter.')
    return
  }

  savingUser.value = true
  try {
    if (editingUserId.value) {
      const payload = {
        full_name: form.full_name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim() || null,
        ...(form.password.trim() ? { password: form.password } : {}),
        ...(form.role === 'organizer'
          ? {
              plan: form.plan,
              duration_days: Number(form.duration_days) || 30
            }
          : {})
      }
      const updated = await store.adminUpdateUser(editingUserId.value, payload)
      toast.success(`Data akun "${updated?.full_name || form.full_name}" berhasil diperbarui.`)
    } else {
      const res = await store.adminCreateUser({
        role: form.role,
        organization_name: form.organization_name.trim() || undefined,
        full_name: form.full_name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim() || undefined,
        password: form.password,
        plan: form.plan,
        duration_days: Number(form.duration_days) || (form.plan === 'free_trial' ? 14 : 30)
      })
      toast.success(`Akun ${form.role} "${res?.user?.full_name || form.full_name}" berhasil ditambahkan.`)
    }
    showUserModal.value = false
  } catch (err) {
    toast.error(err?.message || 'Gagal menyimpan data pengguna.')
  } finally {
    savingUser.value = false
  }
}

async function toggleSuspend(u) {
  const nextSuspend = !u.is_suspended
  const ok = await confirmStore.open({
    title: nextSuspend ? 'Suspend Pengguna' : 'Aktifkan Kembali Pengguna',
    message: nextSuspend
      ? `Tangguhkan akun "${u.full_name || u.email}"? Pengguna tidak akan bisa login atau mengakses API.`
      : `Aktifkan kembali akun "${u.full_name || u.email}"?`,
    confirmText: nextSuspend ? 'Ya, Suspend Akun' : 'Ya, Aktifkan',
    variant: nextSuspend ? 'danger' : 'primary'
  })
  if (!ok) return
  try {
    await store.toggleUserStatus(u)
    toast.success(`Status ${u.full_name || u.email} diperbarui.`)
  } catch (err) {
    toast.error(err?.message || 'Gagal memperbarui status pengguna.')
  }
}

async function setSubscription(u, active) {
  const ok = await confirmStore.open({
    title: active ? 'Aktifkan Langganan Organizer' : 'Tutup Akses Langganan',
    message: active
      ? `Aktifkan paket 1 Bulan Full Access untuk "${u.full_name || u.email}"?`
      : `Tutup akses langganan Organizer "${u.full_name || u.email}" (expired)? Modul organizer akan terkunci.`,
    confirmText: active ? 'Ya, Aktifkan 1 Bulan' : 'Ya, Tutup Akses',
    variant: active ? 'primary' : 'danger'
  })
  if (!ok) return
  try {
    await store.updateOrganizerSubscription(
      u.id,
      active
        ? { plan: 'pro_monthly', status: 'active', duration_days: 30 }
        : { plan: 'unpaid', status: 'expired', duration_days: 0 }
    )
    toast.success(
      active
        ? `Paket 1 Bulan Organizer ${u.full_name || u.email} diaktifkan.`
        : `Akses modul Organizer ${u.full_name || u.email} ditutup (expired).`
    )
  } catch (err) {
    toast.error(err?.message || 'Gagal memperbarui langganan organizer.')
  }
}

async function removeUser(u) {
  const ok = await confirmStore.open({
    title: 'Hapus Akun Pengguna',
    message: `Hapus permanen akun "${u.full_name || u.email}" (${u.role})? Tindakan ini tidak dapat dibatalkan.`,
    confirmText: 'Ya, Hapus Permanen',
    variant: 'danger'
  })
  if (!ok) return
  try {
    await store.adminDeleteUser(u.id)
    toast.success(`Akun "${u.full_name || u.email}" berhasil dihapus.`)
  } catch (err) {
    toast.error(err?.message || 'Gagal menghapus pengguna.')
  }
}
</script>

<template>
  <div class="space-y-6 min-h-[calc(100vh-6rem)]">
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div class="space-y-1">
        <span class="text-[9px] font-bold uppercase tracking-widest text-slate-500 block">
          MASTER DATA
        </span>
        <h1 class="text-3xl font-bold text-black font-sans">Users &amp; Categories Management</h1>
        <p class="text-xs text-slate-500">
          Kelola seluruh kategori event serta akun Customer, Organizer, dan Admin dengan CRUD lengkap.
        </p>
      </div>

      <button
        type="button"
        @click="openCreateUserModal"
        class="inline-flex items-center gap-2 rounded-full border-2 border-black bg-[#72a5e4] px-5 py-2.5 text-xs font-black text-black shadow-[3px_3px_0_#000] hover:-translate-y-0.5 transition-all cursor-pointer shrink-0"
      >
        <UserPlus class="h-4 w-4" />
        <span>+ Tambah Pengguna</span>
      </button>
    </div>

    <!-- Categories CRUD -->
    <div class="rounded-2xl border-2 border-black bg-[#fafaf9] p-6 space-y-4 shadow-[4px_4px_0_#000]">
      <h2 class="text-base font-black text-black">Kategori Event ({{ store.categories.length }})</h2>
      <form @submit.prevent="addCategory" class="flex gap-2.5 max-w-md">
        <input
          v-model="newCat"
          type="text"
          placeholder="Nama kategori baru..."
          class="flex-1 rounded-full border border-black bg-white px-4 py-2 text-xs text-black focus:outline-hidden"
        />
        <button
          type="submit"
          class="rounded-full bg-black px-6 py-2 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
        >
          + Tambah
        </button>
      </form>
      <div class="flex flex-wrap gap-2">
        <span
          v-for="c in store.categories"
          :key="c.id"
          class="inline-flex items-center gap-2 rounded-full border border-black bg-white px-3.5 py-1 text-xs font-semibold text-black"
          :class="{ 'opacity-60': c.is_active === false }"
        >
          <span>{{ c.name }}</span>
          <button
            @click="openEditCategory(c)"
            type="button"
            class="text-slate-500 hover:text-black cursor-pointer"
            title="Edit kategori"
          >
            <Pencil class="h-3 w-3" />
          </button>
          <button
            @click="removeCategory(c)"
            type="button"
            class="text-slate-400 hover:text-rose-600 cursor-pointer"
            title="Hapus kategori"
          >
            <Trash2 class="h-3 w-3" />
          </button>
        </span>
      </div>
    </div>

    <!-- Users CRUD Table -->
    <div class="rounded-2xl border-2 border-black bg-[#fafaf9] overflow-hidden shadow-[4px_4px_0_#000]">
      <div class="border-b-2 border-black px-6 py-4 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h2 class="text-sm font-black text-black">Daftar Pengguna ({{ filteredUsers.length }} / {{ store.adminUsers.length }})</h2>
        <div class="flex flex-wrap items-center gap-2">
          <div class="relative">
            <Search class="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              v-model="userSearch"
              type="text"
              placeholder="Cari nama, email, no. HP..."
              class="rounded-full border border-black bg-[#fafaf9] pl-8 pr-3 py-1.5 text-xs text-black w-56"
            />
          </div>
          <select v-model="roleFilter" class="rounded-full border border-black bg-[#fafaf9] px-3 py-1.5 text-xs font-semibold text-black">
            <option value="all">Semua Role</option>
            <option value="customer">Customer</option>
            <option value="organizer">Organizer</option>
            <option value="admin">Admin</option>
          </select>
        </div>
      </div>
      <div class="overflow-x-auto">
        <table class="min-w-full text-left text-xs">
          <thead class="bg-[#72a5e4]/30 border-b border-black text-[10px] font-bold uppercase text-black">
            <tr>
              <th class="px-6 py-3">NAMA</th>
              <th class="px-6 py-3">EMAIL &amp; KONTAK</th>
              <th class="px-6 py-3">ROLE</th>
              <th class="px-6 py-3">LANGGANAN / STATUS</th>
              <th class="px-6 py-3 text-right">AKSI</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-black/10">
            <tr v-for="u in filteredUsers" :key="u.id" class="hover:bg-white">
              <td class="px-6 py-3.5 font-bold text-black">{{ u.full_name || u.name }}</td>
              <td class="px-6 py-3.5 text-slate-600">
                <div>{{ u.email }}</div>
                <div v-if="u.phone" class="text-[11px] text-slate-400">{{ u.phone }}</div>
              </td>
              <td class="px-6 py-3.5 capitalize font-semibold text-black">{{ u.role }}</td>
              <td class="px-6 py-3.5">
                <div class="flex flex-wrap items-center gap-1.5">
                  <span
                    class="rounded-full border border-black px-3 py-0.5 text-[10px] font-bold text-black"
                    :class="u.is_suspended ? 'bg-rose-100 text-rose-800' : 'bg-[#72a5e4]'"
                  >
                    {{ u.is_suspended ? 'Suspended' : 'Active' }}
                  </span>
                  <span
                    v-if="u.role === 'organizer' && u.subscription"
                    class="inline-flex items-center gap-1 rounded-full border border-black px-2.5 py-0.5 text-[10px] font-bold"
                    :class="u.subscription.is_active ? 'bg-white text-black' : 'bg-rose-100 text-rose-900'"
                  >
                    <component :is="u.subscription.is_active ? CheckCircle2 : Lock" class="h-2.5 w-2.5" />
                    <span v-if="u.subscription.is_active">
                      {{ u.subscription.plan === 'free_trial' ? 'Trial' : 'Pro 1 Bln' }} • {{ u.subscription.days_remaining }} hr
                    </span>
                    <span v-else>Terkunci / Expired</span>
                  </span>
                </div>
              </td>
              <td class="px-6 py-3.5 text-right">
                <div class="inline-flex flex-wrap justify-end gap-1.5">
                  <button
                    @click="openEditUserModal(u)"
                    type="button"
                    class="inline-flex items-center gap-1 rounded-full border border-black bg-white px-2.5 py-1 text-[11px] font-bold hover:bg-slate-100 cursor-pointer"
                  >
                    <Pencil class="h-3 w-3" /> Edit
                  </button>
                  <button
                    v-if="u.role === 'organizer'"
                    @click="setSubscription(u, !u.subscription?.is_active)"
                    type="button"
                    class="rounded-full border border-black px-3 py-1 text-[11px] font-bold cursor-pointer"
                    :class="u.subscription?.is_active ? 'bg-white text-rose-700 hover:bg-rose-50' : 'bg-[#72a5e4] text-black hover:bg-[#5c93d9]'"
                  >
                    {{ u.subscription?.is_active ? 'Tutup Akses' : 'Aktifkan 1 Bln' }}
                  </button>
                  <button
                    v-if="u.id !== authStore.user?.id"
                    @click="toggleSuspend(u)"
                    type="button"
                    class="rounded-full border border-black bg-white px-3 py-1 text-[11px] font-semibold hover:bg-amber-50 cursor-pointer"
                  >
                    {{ u.is_suspended ? 'Aktifkan' : 'Suspend' }}
                  </button>
                  <button
                    v-if="u.id !== authStore.user?.id"
                    @click="removeUser(u)"
                    type="button"
                    class="inline-flex items-center gap-1 rounded-full border border-black bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
                  >
                    <Trash2 class="h-3 w-3" />
                  </button>
                </div>
              </td>
            </tr>
            <tr v-if="!filteredUsers.length">
              <td colspan="5" class="px-6 py-6 text-center text-slate-500">
                Tidak ada data pengguna yang cocok.
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Modal Edit Kategori -->
    <div
      v-if="editingCategory"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-2xs"
    >
      <div class="w-full max-w-md rounded-2xl border-2 border-black bg-white p-6 space-y-4 shadow-[6px_6px_0_#000]">
        <div class="flex items-center justify-between border-b border-black/15 pb-3">
          <h3 class="text-lg font-black text-black">Edit Kategori Event</h3>
          <button @click="editingCategory = null" class="p-1 rounded-full border border-black hover:bg-slate-100">
            <X class="h-4 w-4" />
          </button>
        </div>
        <form @submit.prevent="saveCategoryEdit" class="space-y-3 text-xs">
          <div class="space-y-1">
            <label class="font-bold text-black">Nama Kategori</label>
            <input v-model="catForm.name" type="text" required class="w-full rounded-xl border border-black p-2.5 text-black" />
          </div>
          <div class="space-y-1">
            <label class="font-bold text-black">Deskripsi (Opsional)</label>
            <textarea v-model="catForm.description" rows="2" class="w-full rounded-xl border border-black p-2.5 text-black" />
          </div>
          <label class="inline-flex items-center gap-2 font-bold text-black cursor-pointer">
            <input v-model="catForm.is_active" type="checkbox" />
            <span>Kategori Aktif di Marketplace</span>
          </label>
          <div class="flex justify-end gap-2 pt-2 border-t border-black/15">
            <button type="button" @click="editingCategory = null" class="rounded-full border border-black bg-white px-4 py-2 font-bold">
              Batal
            </button>
            <button type="submit" :disabled="savingCategory" class="rounded-full border border-black bg-[#72a5e4] px-5 py-2 font-black text-black">
              {{ savingCategory ? 'Menyimpan...' : 'Simpan Kategori' }}
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- Modal Tambah / Edit Pengguna -->
    <div
      v-if="showUserModal"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-2xs"
    >
      <div class="w-full max-w-lg rounded-3xl border-2 border-black bg-white p-6 sm:p-8 space-y-5 shadow-[6px_6px_0_#000]">
        <div class="flex items-center justify-between border-b border-black/20 pb-3">
          <div>
            <h3 class="text-xl font-bold text-black font-editorial">
              {{ editingUserId ? 'Edit Data Pengguna' : 'Tambah Akun Pengguna Baru' }}
            </h3>
            <p class="text-[11px] text-slate-500">
              {{ editingUserId ? 'Perbarui profil, kontak, reset password, atau masa aktif Organizer.' : 'Buat akun Customer, Organizer, atau Admin baru secara langsung.' }}
            </p>
          </div>
          <button @click="showUserModal = false" class="p-1 rounded-full border border-black hover:bg-slate-100 cursor-pointer">
            <X class="h-4 w-4" />
          </button>
        </div>

        <form @submit.prevent="handleSaveUser" class="space-y-3.5 text-xs">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div class="space-y-1">
              <label class="font-bold text-black">Role Akun</label>
              <select
                v-model="form.role"
                :disabled="Boolean(editingUserId)"
                class="w-full rounded-xl border border-black p-2.5 text-black bg-white disabled:bg-slate-100"
              >
                <option value="customer">Customer (Peserta)</option>
                <option value="organizer">Organizer (Panitia/EO)</option>
                <option value="admin">Platform Admin</option>
              </select>
            </div>
            <div v-if="!editingUserId && form.role === 'organizer'" class="space-y-1">
              <label class="font-bold text-black">Nama Organisasi</label>
              <input
                v-model="form.organization_name"
                type="text"
                placeholder="Nusantara Event Lab"
                class="w-full rounded-xl border border-black p-2.5 text-black focus:outline-hidden"
              />
            </div>
            <div class="space-y-1" :class="{ 'sm:col-span-2': editingUserId || form.role !== 'organizer' }">
              <label class="font-bold text-black">Nama Lengkap / PIC</label>
              <input
                v-model="form.full_name"
                type="text"
                required
                placeholder="Nama Lengkap"
                class="w-full rounded-xl border border-black p-2.5 text-black focus:outline-hidden"
              />
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div class="space-y-1">
              <label class="font-bold text-black">Email Akun</label>
              <input
                v-model="form.email"
                type="email"
                required
                placeholder="user@domain.id"
                class="w-full rounded-xl border border-black p-2.5 text-black focus:outline-hidden"
              />
            </div>
            <div class="space-y-1">
              <label class="font-bold text-black">Kontak / No. WhatsApp</label>
              <input
                v-model="form.phone"
                type="tel"
                placeholder="0812xxxxxxxx"
                class="w-full rounded-xl border border-black p-2.5 text-black focus:outline-hidden"
              />
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div class="space-y-1" :class="{ 'sm:col-span-3': form.role !== 'organizer' }">
              <label class="font-bold text-black">
                {{ editingUserId ? 'Password Baru (Opsional)' : 'Password Awal' }}
              </label>
              <input
                v-model="form.password"
                type="text"
                :required="!editingUserId"
                placeholder="Minimal 6 karakter"
                class="w-full rounded-xl border border-black p-2.5 text-black focus:outline-hidden"
              />
            </div>
            <div v-if="form.role === 'organizer'" class="space-y-1">
              <label class="font-bold text-black">Paket Akses</label>
              <select
                v-model="form.plan"
                @change="form.duration_days = form.plan === 'free_trial' ? 14 : 30"
                class="w-full rounded-xl border border-black p-2.5 text-black bg-white focus:outline-hidden"
              >
                <option value="pro_monthly">TERRA Subscribe (30 hr)</option>
                <option value="free_trial">Free Trial 14 Hari</option>
              </select>
            </div>
            <div v-if="form.role === 'organizer'" class="space-y-1">
              <label class="font-bold text-black">Durasi (Hari)</label>
              <input
                v-model="form.duration_days"
                type="number"
                min="1"
                max="3650"
                class="w-full rounded-xl border border-black p-2.5 text-black focus:outline-hidden"
              />
            </div>
          </div>

          <div class="pt-4 flex justify-end gap-2.5 border-t border-black/20">
            <button
              type="button"
              @click="showUserModal = false"
              class="rounded-full border border-black bg-white px-5 py-2 font-semibold text-black hover:bg-slate-100 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              :disabled="savingUser"
              class="rounded-full border border-black bg-[#72a5e4] px-6 py-2 font-bold text-black hover:bg-[#5c93d9] disabled:opacity-50 cursor-pointer"
            >
              {{ savingUser ? 'Menyimpan...' : editingUserId ? 'Simpan Perubahan' : 'Buat Akun' }}
            </button>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>
