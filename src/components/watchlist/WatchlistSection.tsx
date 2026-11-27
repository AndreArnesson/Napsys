import { useState, useCallback, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Plus, Trash2, Star, Loader2, X, ArrowUp, ArrowDown, ArrowLeft, ArrowRight } from 'lucide-react';
import { toast } from 'sonner';
import debounce from 'lodash/debounce';
import { useLanguage } from '@/i18n/LanguageContext';
import { dashboardExperience } from '@/i18n/dashboardExperience';

interface WatchlistItem {
  id: string;
  ticker: string;
  company_name: string | null;
  company_id: string | null;
  conviction: string | null;
  notes: string | null;
  buy_more: boolean;
  ai_impact: string | null;
  custom_columns: Record<string, string>;
}

export function WatchlistSection() {
  const { user } = useAuth();
  const { language } = useLanguage();
  const copy = dashboardExperience[language];
  const fixedColumns = [
    { key: 'ticker', label: copy.ticker },
    { key: 'company_name', label: copy.companyName },
    { key: 'conviction', label: copy.conviction },
    { key: 'notes', label: copy.notes },
  ];
  const queryClient = useQueryClient();
  const [newColName, setNewColName] = useState('');
  const [addColOpen, setAddColOpen] = useState(false);
  const [columnOrder, setColumnOrder] = useState<string[]>([]);

  const { data: watchlist, isLoading, isError, refetch } = useQuery({
    queryKey: ['watchlist', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('watchlist')
        .select('*')
        .eq('user_id', user!.id)
        .order('created_at', { ascending: true });
      if (error) throw error;
      return (data || []).map((item: any) => ({
        ...item,
        custom_columns: (item.custom_columns as Record<string, string>) || {},
      })) as WatchlistItem[];
    },
    enabled: !!user,
  });

  // Derive custom column names from all rows, preserving order
  const customColumnNames = useMemo(() => {
    if (!watchlist) return [];
    const names = new Set<string>();
    watchlist.forEach(item => {
      Object.keys(item.custom_columns || {}).forEach(k => names.add(k));
    });
    const allNames = Array.from(names);
    // If we have a stored order, use it; otherwise use discovery order
    if (columnOrder.length > 0) {
      const ordered = columnOrder.filter(n => allNames.includes(n));
      const remaining = allNames.filter(n => !columnOrder.includes(n));
      return [...ordered, ...remaining];
    }
    return allNames;
  }, [watchlist, columnOrder]);

  const updateMutation = useMutation({
    mutationFn: async ({ itemId, updates }: { itemId: string; updates: Record<string, any> }) => {
      const { error } = await supabase.from('watchlist').update(updates as any).eq('id', itemId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['watchlist'] });
    },
    onError: () => toast.error(copy.saveFailed),
  });

  const addRowMutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('watchlist').insert({
        ticker: '',
        user_id: user!.id,
        custom_columns: {},
      } as any);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['watchlist'] });
    },
    onError: () => toast.error(copy.addFailed),
  });

  const deleteMutation = useMutation({
    mutationFn: async (itemId: string) => {
      const { error } = await supabase.from('watchlist').delete().eq('id', itemId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['watchlist'] });
    },
  });

  const debouncedUpdate = useCallback(
    debounce((itemId: string, updates: Record<string, any>) => {
      updateMutation.mutate({ itemId, updates });
    }, 800),
    []
  );

  const handleCellChange = (item: WatchlistItem, field: string, value: string) => {
    if (['ticker', 'company_name', 'conviction', 'notes', 'ai_impact'].includes(field)) {
      debouncedUpdate(item.id, { [field]: value || null });
    } else {
      const newCustom = { ...item.custom_columns, [field]: value };
      debouncedUpdate(item.id, { custom_columns: newCustom });
    }
  };

  const handleAddColumn = () => {
    if (!newColName.trim()) return;
    if (watchlist) {
      watchlist.forEach(item => {
        if (!(newColName in (item.custom_columns || {}))) {
          const newCustom = { ...item.custom_columns, [newColName]: '' };
          updateMutation.mutate({ itemId: item.id, updates: { custom_columns: newCustom } });
        }
      });
    }
    setColumnOrder(prev => [...prev, newColName]);
    setNewColName('');
    setAddColOpen(false);
    toast.success(`${copy.columnAdded}: ${newColName}`);
  };

  const handleDeleteColumn = (colName: string) => {
    if (!watchlist) return;
    watchlist.forEach(item => {
      const newCustom = { ...item.custom_columns };
      delete newCustom[colName];
      updateMutation.mutate({ itemId: item.id, updates: { custom_columns: newCustom } });
    });
    setColumnOrder(prev => prev.filter(n => n !== colName));
    toast.success(`${copy.columnRemoved}: ${colName}`);
  };

  // Move row up/down
  const moveRow = async (index: number, direction: 'up' | 'down') => {
    if (!watchlist) return;
    const newIndex = direction === 'up' ? index - 1 : index + 1;
    if (newIndex < 0 || newIndex >= watchlist.length) return;
    
    // Swap created_at timestamps to reorder
    const itemA = watchlist[index];
    const itemB = watchlist[newIndex];
    await supabase.from('watchlist').update({ created_at: itemB.id } as any).eq('id', 'noop'); // dummy
    
    // We swap by updating created_at of both
    const tempDate = new Date().toISOString();
    const dateA = (itemA as any).created_at;
    const dateB = (itemB as any).created_at;
    
    await Promise.all([
      supabase.from('watchlist').update({ created_at: dateB } as any).eq('id', itemA.id),
      supabase.from('watchlist').update({ created_at: dateA } as any).eq('id', itemB.id),
    ]);
    queryClient.invalidateQueries({ queryKey: ['watchlist'] });
  };

  // Move custom column left/right
  const moveColumn = (colIndex: number, direction: 'left' | 'right') => {
    const cols = [...customColumnNames];
    const newIndex = direction === 'left' ? colIndex - 1 : colIndex + 1;
    if (newIndex < 0 || newIndex >= cols.length) return;
    [cols[colIndex], cols[newIndex]] = [cols[newIndex], cols[colIndex]];
    setColumnOrder(cols);
  };

  return (
    <section className="space-y-4" aria-labelledby="watchlist-heading">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Star className="h-5 w-5 shrink-0 text-primary" />
          <div><h2 id="watchlist-heading" className="text-lg font-semibold">{copy.watchlist}</h2><p className="mt-1 text-sm text-muted-foreground">{copy.watchlistDescription}</p></div>
        </div>
        {!!watchlist?.length && <Button variant="outline" size="sm" className="self-start" onClick={() => addRowMutation.mutate()} disabled={addRowMutation.isPending}><Plus className="h-4 w-4" />{copy.addRow}</Button>}
      </div>

      {isLoading ? (
        <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
      ) : isError ? (
        <Card><CardContent className="flex flex-col items-center gap-3 py-10 text-center"><h3 className="font-semibold">{copy.watchlistLoadFailed}</h3><Button variant="outline" onClick={() => refetch()}>{copy.retry}</Button></CardContent></Card>
      ) : !watchlist?.length ? (
        <Card className="border-dashed bg-card/60 shadow-none"><CardContent className="flex flex-col items-center px-6 py-10 text-center"><Star className="mb-4 h-6 w-6 text-primary/60" /><h3 className="font-semibold">{copy.watchlistEmpty}</h3><p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">{copy.watchlistEmptyDescription}</p><Button variant="outline" className="mt-5" onClick={() => addRowMutation.mutate()} disabled={addRowMutation.isPending}>{addRowMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}{copy.addRow}</Button></CardContent></Card>
      ) : (
        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40 hover:bg-muted/40">
                    <TableHead className="w-10"></TableHead>
                    {fixedColumns.map(col => (
                      <TableHead key={col.key} className={col.key === 'notes' ? 'min-w-[200px]' : 'min-w-[140px]'}>{col.label}</TableHead>
                    ))}
                    {customColumnNames.map((colName, ci) => (
                      <TableHead key={colName} className="min-w-[100px]">
                        <div className="flex items-center gap-1">
                          <div className="flex flex-col">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-4 w-4 opacity-40 hover:opacity-100"
                              onClick={() => moveColumn(ci, 'left')}
                              disabled={ci === 0}
                              aria-label={`${copy.moveLeft}: ${colName}`}
                            >
                              <ArrowLeft className="h-3 w-3" />
                            </Button>
                          </div>
                          <span className="flex-1">{colName}</span>
                          <div className="flex flex-col gap-0.5">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-4 w-4 opacity-40 hover:opacity-100"
                              onClick={() => moveColumn(ci, 'right')}
                              disabled={ci === customColumnNames.length - 1}
                              aria-label={`${copy.moveRight}: ${colName}`}
                            >
                              <ArrowRight className="h-3 w-3" />
                            </Button>
                          </div>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-5 w-5 opacity-50 hover:opacity-100"
                            onClick={() => handleDeleteColumn(colName)}
                            aria-label={`${copy.removeColumn}: ${colName}`}
                          >
                            <X className="h-3 w-3" />
                          </Button>
                        </div>
                      </TableHead>
                    ))}
                    <TableHead className="w-[140px]">
                      <Popover open={addColOpen} onOpenChange={setAddColOpen}>
                        <PopoverTrigger asChild>
                          <Button variant="ghost" size="sm" className="h-8 gap-1.5 whitespace-nowrap text-xs">
                            <Plus className="h-4 w-4" />
                            {copy.addColumn}
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-56" align="end">
                          <div className="space-y-2">
                            <Label htmlFor="watchlist-column-name">{copy.newColumn}</Label>
                            <Input
                              id="watchlist-column-name"
                              placeholder={copy.columnName}
                              value={newColName}
                              onChange={(e) => setNewColName(e.target.value)}
                              onKeyDown={(e) => e.key === 'Enter' && handleAddColumn()}
                            />
                            <Button size="sm" onClick={handleAddColumn} disabled={!newColName.trim()} className="w-full">
                              {copy.addColumn}
                            </Button>
                          </div>
                        </PopoverContent>
                      </Popover>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {watchlist?.map((item, rowIndex) => (
                    <TableRow key={item.id}>
                      <TableCell className="p-1">
                        <div className="flex flex-col items-center gap-0.5">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-5 w-5 opacity-40 hover:opacity-100"
                            onClick={() => moveRow(rowIndex, 'up')}
                            disabled={rowIndex === 0}
                            aria-label={`${copy.moveUp}: ${item.ticker || rowIndex + 1}`}
                          >
                            <ArrowUp className="h-3 w-3" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-5 w-5 opacity-40 hover:opacity-100"
                            onClick={() => moveRow(rowIndex, 'down')}
                            disabled={rowIndex === (watchlist?.length ?? 0) - 1}
                            aria-label={`${copy.moveDown}: ${item.ticker || rowIndex + 1}`}
                          >
                            <ArrowDown className="h-3 w-3" />
                          </Button>
                        </div>
                      </TableCell>
                      {fixedColumns.map(col => (
                        <TableCell key={col.key} className="p-1">
                          <Input
                            className={`h-10 border-transparent bg-transparent text-sm transition-colors hover:border-input focus:border-input ${col.key === 'ticker' ? 'font-mono' : ''}`}
                            aria-label={`${col.label}: ${item.ticker || rowIndex + 1}`}
                            defaultValue={(item as any)[col.key] || ''}
                            placeholder="—"
                            onBlur={(e) => handleCellChange(item, col.key, e.target.value)}
                          />
                        </TableCell>
                      ))}
                      {customColumnNames.map(colName => (
                        <TableCell key={colName} className="p-1">
                          <Input
                            className="h-10 border-transparent bg-transparent text-sm transition-colors hover:border-input focus:border-input"
                            aria-label={`${colName}: ${item.ticker || rowIndex + 1}`}
                            defaultValue={item.custom_columns?.[colName] || ''}
                            placeholder="—"
                            onBlur={(e) => handleCellChange(item, colName, e.target.value)}
                          />
                        </TableCell>
                      ))}
                      <TableCell className="p-1">
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-destructive" aria-label={`${copy.removeRow}: ${item.ticker || rowIndex + 1}`} onClick={() => deleteMutation.mutate(item.id)}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                  {/* Add row button */}
                  <TableRow>
                    <TableCell colSpan={fixedColumns.length + customColumnNames.length + 2} className="p-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="w-full gap-1 text-muted-foreground hover:text-foreground"
                        onClick={() => addRowMutation.mutate()}
                        disabled={addRowMutation.isPending}
                      >
                        {addRowMutation.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                        {copy.addRow}
                      </Button>
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}
    </section>
  );
}
