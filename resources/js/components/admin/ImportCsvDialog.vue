<script setup lang="ts">
import InputError from '@/components/InputError.vue';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import { type ResourceMeta } from '@/types/admin';
import { useForm } from '@inertiajs/vue3';
import { Download, Upload } from 'lucide-vue-next';
import { computed, ref } from 'vue';

const props = defineProps<{
    resource: ResourceMeta;
    columns: Record<string, string>;
}>();

const open = ref(false);
const input = ref<HTMLInputElement | null>(null);
const form = useForm<{ file: File | null }>({ file: null });

const baseUrl = computed(() => `/admin/${props.resource.key}`);

// Row errors come back as rows.<line>, so they can be listed one per line
const rowErrors = computed(() =>
    Object.entries(form.errors as Record<string, string>)
        .filter(([key]) => key.startsWith('rows.'))
        .sort(([a], [b]) => Number(a.slice(5)) - Number(b.slice(5)))
        .map(([, message]) => message),
);

const pick = (event: Event) => {
    form.file = (event.target as HTMLInputElement).files?.[0] ?? null;
    form.clearErrors();
};

const submit = () => {
    form.post(`${baseUrl.value}/import`, {
        forceFormData: true,
        preserveScroll: true,
        onSuccess: () => {
            open.value = false;
            form.reset();
            if (input.value) input.value.value = '';
        },
    });
};
</script>

<template>
    <Dialog v-model:open="open">
        <DialogTrigger as-child>
            <Button variant="outline">
                <Upload class="size-4" />
                Import CSV
            </Button>
        </DialogTrigger>
        <DialogContent class="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
            <form class="space-y-5" @submit.prevent="submit">
                <DialogHeader>
                    <DialogTitle>
                        Import {{ resource.label.toLowerCase() }}
                    </DialogTitle>
                    <DialogDescription>
                        Upload a CSV file with one
                        {{ resource.singular.toLowerCase() }} per row. The first
                        row holds the column names below; only
                        <strong>name</strong> and <strong>region</strong>
                        are required. Places that already exist are skipped, and
                        nothing is saved while a row has an error.
                    </DialogDescription>
                </DialogHeader>

                <a
                    :href="`${baseUrl}/import/example`"
                    class="inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline"
                >
                    <Download class="size-4" />
                    Download example CSV
                </a>

                <details class="rounded-lg border border-sidebar-border">
                    <summary
                        class="cursor-pointer px-4 py-2.5 text-sm font-medium"
                    >
                        Columns
                    </summary>
                    <dl
                        class="grid gap-x-4 gap-y-2 border-t border-sidebar-border px-4 py-3 text-sm sm:grid-cols-[auto_1fr]"
                    >
                        <template
                            v-for="(help, column) in columns"
                            :key="column"
                        >
                            <dt class="font-mono text-xs leading-5">
                                {{ column }}
                            </dt>
                            <dd class="text-muted-foreground">{{ help }}</dd>
                        </template>
                    </dl>
                </details>

                <div class="space-y-2">
                    <input
                        ref="input"
                        type="file"
                        accept=".csv,text/csv"
                        aria-label="CSV file"
                        class="block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-muted file:px-3 file:py-2 file:text-sm file:font-medium hover:file:bg-muted/70"
                        @change="pick"
                    />
                    <InputError :message="form.errors.file" />
                    <ul
                        v-if="rowErrors.length"
                        class="max-h-48 space-y-1 overflow-y-auto rounded-md bg-red-500/10 p-3 text-sm text-red-700 dark:text-red-400"
                    >
                        <li v-for="message in rowErrors" :key="message">
                            {{ message }}
                        </li>
                    </ul>
                </div>

                <DialogFooter class="gap-2">
                    <DialogClose as-child>
                        <Button type="button" variant="secondary">
                            Cancel
                        </Button>
                    </DialogClose>
                    <Button
                        type="submit"
                        :disabled="!form.file || form.processing"
                    >
                        {{ form.processing ? 'Importing…' : 'Import' }}
                    </Button>
                </DialogFooter>
            </form>
        </DialogContent>
    </Dialog>
</template>
